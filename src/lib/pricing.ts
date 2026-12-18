export type ModelCategory = "flagship" | "reasoning" | "fast" | "open-weights";

export interface ModelSpec {
  id: string;
  openrouterId: string;
  name: string;
  provider: string;
  category: ModelCategory;
  inputPer1M: number;
  outputPer1M: number;
  cachedInputPer1M: number;
  batchDiscountPct: number;
  contextWindow: number;
  maxOutputTokens: number;
  supportsVision: boolean;
  supportsTools: boolean;
  supportsReasoning: boolean;
  notes: string;
  updatedAt: string;
}

export interface WorkloadInput {
  inputTokensPerReq: number;
  outputTokensPerReq: number;
  requestsPerDay: number;
  cachedInputPct: number;
  useBatchApi: boolean;
}

export interface ModelCostBreakdown {
  model: ModelSpec;
  perRequestUsd: number;
  dailyUsd: number;
  monthlyUsd: number;
  yearlyUsd: number;
  inputCostMonthlyUsd: number;
  outputCostMonthlyUsd: number;
  savingsFromCacheAndBatchPct: number;
}

export interface RankedModelCost extends ModelCostBreakdown {
  deltaVsBaselinePct: number;
  monthlySavingsVsBaselineUsd: number;
}

export interface TokenEstimate {
  characters: number;
  words: number;
  lines: number;
  bytes: number;
  estimatedTokens: number;
  englishTokensEstimate: number;
  codeTokensEstimate: number;
}

function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

/**
 * Estimates LLM token counts locally without external tokenizer weights.
 * Uses calibrated character/word/punctuation heuristics for English prose vs code/JSON.
 */
export function estimateTokens(text: string): TokenEstimate {
  if (!text) {
    return {
      characters: 0,
      words: 0,
      lines: 0,
      bytes: 0,
      estimatedTokens: 0,
      englishTokensEstimate: 0,
      codeTokensEstimate: 0,
    };
  }

  const characters = text.length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = text.split(/\r\n|\r|\n/).length;
  const bytes = new TextEncoder().encode(text).length;

  // Symbol/punctuation density helps distinguish prose (~4 chars/token) from code/JSON (~3.2 chars/token).
  const symbolMatches = text.match(/[{}[\]();:=<>.,/\\`"'+\-*&|!@#$%^~?]/g);
  const symbolCount = symbolMatches ? symbolMatches.length : 0;
  const symbolRatio = characters > 0 ? symbolCount / characters : 0;

  const englishTokensEstimate = Math.max(1, Math.round((words * 1.33 + characters / 4.0) / 2));
  const codeTokensEstimate = Math.max(1, Math.round(characters / 3.25 + symbolCount * 0.15));

  const codeWeight = Math.min(1, Math.max(0, (symbolRatio - 0.04) / 0.12));
  const blended = Math.round(
    englishTokensEstimate * (1 - codeWeight) + codeTokensEstimate * codeWeight
  );

  return {
    characters,
    words,
    lines,
    bytes,
    estimatedTokens: Math.max(1, blended),
    englishTokensEstimate,
    codeTokensEstimate,
  };
}

/**
 * Computes per-request, daily, monthly (30-day), and yearly API costs for a model.
 */
export function calculateModelCost(model: ModelSpec, rawInput: WorkloadInput): ModelCostBreakdown {
  const inputTokensPerReq = clampNonNegative(rawInput.inputTokensPerReq);
  const outputTokensPerReq = clampNonNegative(rawInput.outputTokensPerReq);
  const requestsPerDay = clampNonNegative(rawInput.requestsPerDay);
  const cachedInputPct = clampPct(rawInput.cachedInputPct);
  const useBatchApi = Boolean(rawInput.useBatchApi);

  const batchMultiplier =
    useBatchApi && model.batchDiscountPct > 0
      ? Math.max(0, 1 - clampPct(model.batchDiscountPct) / 100)
      : 1;

  const cachedFraction = cachedInputPct / 100;
  const uncachedFraction = 1 - cachedFraction;

  const uncachedInputCostPerReq =
    ((inputTokensPerReq * uncachedFraction) / 1_000_000) * model.inputPer1M;
  const cachedInputCostPerReq =
    ((inputTokensPerReq * cachedFraction) / 1_000_000) * model.cachedInputPer1M;
  const rawInputCostPerReq = uncachedInputCostPerReq + cachedInputCostPerReq;
  const rawOutputCostPerReq = (outputTokensPerReq / 1_000_000) * model.outputPer1M;

  const fullListInputCostPerReq = (inputTokensPerReq / 1_000_000) * model.inputPer1M;
  const fullListPerReq = fullListInputCostPerReq + rawOutputCostPerReq;

  const inputCostPerReq = rawInputCostPerReq * batchMultiplier;
  const outputCostPerReq = rawOutputCostPerReq * batchMultiplier;
  const perRequestUsd = inputCostPerReq + outputCostPerReq;

  const dailyUsd = perRequestUsd * requestsPerDay;
  const monthlyUsd = dailyUsd * 30;
  const yearlyUsd = dailyUsd * 365;

  const inputCostMonthlyUsd = inputCostPerReq * requestsPerDay * 30;
  const outputCostMonthlyUsd = outputCostPerReq * requestsPerDay * 30;

  const savingsFromCacheAndBatchPct =
    fullListPerReq > 0 ? Math.max(0, ((fullListPerReq - perRequestUsd) / fullListPerReq) * 100) : 0;

  return {
    model,
    perRequestUsd,
    dailyUsd,
    monthlyUsd,
    yearlyUsd,
    inputCostMonthlyUsd,
    outputCostMonthlyUsd,
    savingsFromCacheAndBatchPct,
  };
}

/**
 * Ranks all models by monthly cost ascending and compares each against a chosen baseline model.
 */
export function rankModelsForWorkload(
  models: ModelSpec[],
  input: WorkloadInput,
  baselineModelId?: string
): RankedModelCost[] {
  const breakdowns = models.map((model) => calculateModelCost(model, input));
  const baseline =
    breakdowns.find((b) => b.model.id === baselineModelId) ?? breakdowns[0];
  const baselineMonthly = baseline ? baseline.monthlyUsd : 0;

  return breakdowns
    .map((item) => {
      const monthlySavingsVsBaselineUsd = baselineMonthly - item.monthlyUsd;
      const deltaVsBaselinePct =
        baselineMonthly > 0
          ? ((item.monthlyUsd - baselineMonthly) / baselineMonthly) * 100
          : 0;
      return {
        ...item,
        deltaVsBaselinePct,
        monthlySavingsVsBaselineUsd,
      };
    })
    .sort((a, b) => a.monthlyUsd - b.monthlyUsd);
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "$0.00";
  if (amount < 0.0001) return `$${amount.toFixed(6)}`;
  if (amount < 0.01) return `$${amount.toFixed(4)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  if (amount < 1000) return `$${amount.toFixed(2)}`;
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatTokens(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1_000_000) {
    const millions = count / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (count >= 1_000) {
    const k = count / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return count.toLocaleString("en-US");
}
