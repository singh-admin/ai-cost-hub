import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ModelSpec } from "../src/lib/pricing.ts";

export interface ModelsDataset {
  schemaVersion: number;
  lastSyncedAt: string;
  source: string;
  models: ModelSpec[];
}

export interface OpenRouterRemoteModel {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
    input_cache_read?: string | number;
  };
  top_provider?: {
    context_length?: number;
    max_completion_tokens?: number;
  };
}

const OPENROUTER_MODELS_ENDPOINT = "https://openrouter.ai/api/v1/models";

function toPerMillionUsd(perTokenRaw: string | number | undefined): number | null {
  if (perTokenRaw === undefined || perTokenRaw === null) return null;
  const num = Number(perTokenRaw);
  if (!Number.isFinite(num) || num < 0) return null;
  // OpenRouter expresses pricing per single token; convert to USD per 1M tokens.
  return Math.round(num * 1_000_000 * 10000) / 10000;
}

/**
 * Merges live OpenRouter pricing metadata into the curated dataset without dropping
 * local editorial notes, categories, or capability flags.
 */
export function mergeOpenRouterPricing(
  dataset: ModelsDataset,
  remoteModels: OpenRouterRemoteModel[],
  nowIso: string = new Date().toISOString()
): { dataset: ModelsDataset; updatedCount: number } {
  const remoteById = new Map<string, OpenRouterRemoteModel>();
  for (const remote of remoteModels) {
    if (remote && typeof remote.id === "string") {
      remoteById.set(remote.id, remote);
    }
  }

  const todayDate = nowIso.slice(0, 10);
  let updatedCount = 0;

  const updatedModels = dataset.models.map((localModel) => {
    const remote = remoteById.get(localModel.openrouterId);
    if (!remote || !remote.pricing) {
      return localModel;
    }

    const remoteInput = toPerMillionUsd(remote.pricing.prompt);
    const remoteOutput = toPerMillionUsd(remote.pricing.completion);
    if (remoteInput === null || remoteOutput === null) {
      return localModel;
    }

    const remoteCached = toPerMillionUsd(remote.pricing.input_cache_read);
    const nextCached =
      remoteCached !== null
        ? remoteCached
        : localModel.inputPer1M > 0
          ? Math.round(
              remoteInput * (localModel.cachedInputPer1M / localModel.inputPer1M) * 10000
            ) / 10000
          : remoteInput;

    const remoteContext =
      typeof remote.context_length === "number" && remote.context_length > 0
        ? remote.context_length
        : localModel.contextWindow;

    const remoteMaxOut =
      typeof remote.top_provider?.max_completion_tokens === "number" &&
      remote.top_provider.max_completion_tokens > 0
        ? remote.top_provider.max_completion_tokens
        : localModel.maxOutputTokens;

    const changed =
      remoteInput !== localModel.inputPer1M ||
      remoteOutput !== localModel.outputPer1M ||
      nextCached !== localModel.cachedInputPer1M ||
      remoteContext !== localModel.contextWindow ||
      remoteMaxOut !== localModel.maxOutputTokens;

    if (changed) {
      updatedCount += 1;
    }

    return {
      ...localModel,
      inputPer1M: remoteInput,
      outputPer1M: remoteOutput,
      cachedInputPer1M: nextCached,
      contextWindow: remoteContext,
      maxOutputTokens: remoteMaxOut,
      updatedAt: changed ? todayDate : localModel.updatedAt,
    };
  });

  return {
    dataset: {
      ...dataset,
      lastSyncedAt: nowIso,
      source: updatedCount > 0 ? "openrouter-live-sync" : dataset.source,
      models: updatedModels,
    },
    updatedCount,
  };
}

async function runSync(): Promise<void> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const dataPath = path.resolve(__dirname, "../src/data/models.json");
  const raw = await readFile(dataPath, "utf8");
  const current = JSON.parse(raw) as ModelsDataset;

  try {
    const response = await fetch(OPENROUTER_MODELS_ENDPOINT, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn(`Sync skipped: OpenRouter API returned HTTP ${response.status}. Keeping baseline data.`);
      return;
    }

    const payload = (await response.json()) as { data?: OpenRouterRemoteModel[] };
    const remoteList = Array.isArray(payload.data) ? payload.data : [];

    if (remoteList.length === 0) {
      console.warn("Sync skipped: OpenRouter API returned no models. Keeping baseline data.");
      return;
    }

    const { dataset, updatedCount } = mergeOpenRouterPricing(current, remoteList);
    await writeFile(dataPath, `${JSON.stringify(dataset, null, 2)}\n`, "utf8");
    console.log(
      `Synced ${remoteList.length} remote models; updated ${updatedCount} tracked models in src/data/models.json.`
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Sync skipped (network/offline: ${message}). Existing models.json preserved.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSync();
}
