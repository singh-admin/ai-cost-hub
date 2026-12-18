import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateModelCost,
  estimateTokens,
  formatTokens,
  formatUsd,
  rankModelsForWorkload,
  type ModelSpec,
} from "../src/lib/pricing.ts";
import { mergeOpenRouterPricing, type ModelsDataset } from "../scripts/sync-models.ts";

const sampleModelA: ModelSpec = {
  id: "test-flagship",
  openrouterId: "test/flagship",
  name: "Test Flagship",
  provider: "TestCo",
  category: "flagship",
  inputPer1M: 2.0,
  outputPer1M: 10.0,
  cachedInputPer1M: 0.5,
  batchDiscountPct: 50,
  contextWindow: 128000,
  maxOutputTokens: 16384,
  supportsVision: true,
  supportsTools: true,
  supportsReasoning: false,
  notes: "Test flagship model",
  updatedAt: "2026-12-18",
};

const sampleModelB: ModelSpec = {
  id: "test-fast",
  openrouterId: "test/fast",
  name: "Test Fast",
  provider: "TestCo",
  category: "fast",
  inputPer1M: 0.2,
  outputPer1M: 0.8,
  cachedInputPer1M: 0.05,
  batchDiscountPct: 50,
  contextWindow: 1000000,
  maxOutputTokens: 8192,
  supportsVision: true,
  supportsTools: true,
  supportsReasoning: false,
  notes: "Test fast model",
  updatedAt: "2026-12-18",
};

describe("calculateModelCost", () => {
  it("computes exact request, daily, monthly, and yearly costs without discounts", () => {
    const res = calculateModelCost(sampleModelA, {
      inputTokensPerReq: 500_000,
      outputTokensPerReq: 100_000,
      requestsPerDay: 2,
      cachedInputPct: 0,
      useBatchApi: false,
    });

    // Per req: 0.5 * $2 + 0.1 * $10 = $1 + $1 = $2
    assert.equal(res.perRequestUsd, 2);
    assert.equal(res.dailyUsd, 4);
    assert.equal(res.monthlyUsd, 120);
    assert.equal(res.yearlyUsd, 1460);
    assert.equal(res.savingsFromCacheAndBatchPct, 0);
  });

  it("applies cached input rate and batch discount accurately", () => {
    const res = calculateModelCost(sampleModelA, {
      inputTokensPerReq: 1_000_000,
      outputTokensPerReq: 0,
      requestsPerDay: 1,
      cachedInputPct: 50,
      useBatchApi: true,
    });

    // 50% uncached ($2) + 50% cached ($0.5) = $1.25; batch 50% off -> $0.625
    assert.equal(res.perRequestUsd, 0.625);
    assert.ok(Math.abs(res.savingsFromCacheAndBatchPct - 68.75) < 0.001);
  });

  it("clamps negative inputs safely to zero", () => {
    const res = calculateModelCost(sampleModelA, {
      inputTokensPerReq: -500,
      outputTokensPerReq: Number.NaN,
      requestsPerDay: -10,
      cachedInputPct: 200,
      useBatchApi: false,
    });
    assert.equal(res.monthlyUsd, 0);
  });
});

describe("estimateTokens", () => {
  it("returns zero counts for empty text", () => {
    const est = estimateTokens("");
    assert.equal(est.estimatedTokens, 0);
    assert.equal(est.words, 0);
  });

  it("estimates English prose and code reasonably", () => {
    const prose = estimateTokens("Hello world, this is a simple sentence to test token counting.");
    assert.ok(prose.words === 11);
    assert.ok(prose.estimatedTokens >= 12 && prose.estimatedTokens <= 20);

    const code = estimateTokens("const sum = (a: number, b: number): number => a + b;");
    assert.ok(code.estimatedTokens >= 12);
  });
});

describe("rankModelsForWorkload & formatters", () => {
  it("sorts models ascending by monthly cost and computes savings vs baseline", () => {
    const ranked = rankModelsForWorkload(
      [sampleModelA, sampleModelB],
      {
        inputTokensPerReq: 2000,
        outputTokensPerReq: 500,
        requestsPerDay: 1000,
        cachedInputPct: 0,
        useBatchApi: false,
      },
      sampleModelA.id
    );

    assert.equal(ranked[0].model.id, "test-fast");
    assert.equal(ranked[1].model.id, "test-flagship");
    assert.ok(ranked[0].deltaVsBaselinePct < -80);
    assert.ok(ranked[0].monthlySavingsVsBaselineUsd > 0);
  });

  it("formats USD and token counts cleanly", () => {
    assert.equal(formatUsd(0), "$0.00");
    assert.equal(formatUsd(0.0025), "$0.0025");
    assert.equal(formatUsd(1234.5), "$1,234.50");
    assert.equal(formatTokens(128000), "128K");
    assert.equal(formatTokens(1048576), "1.0M");
  });
});

describe("mergeOpenRouterPricing", () => {
  it("updates tracked model rates and context length from remote data", () => {
    const dataset: ModelsDataset = {
      schemaVersion: 1,
      lastSyncedAt: "2026-12-01T00:00:00.000Z",
      source: "curated-baseline",
      models: [sampleModelA, sampleModelB],
    };

    const { dataset: next, updatedCount } = mergeOpenRouterPricing(
      dataset,
      [
        {
          id: "test/flagship",
          context_length: 256000,
          pricing: {
            prompt: "0.0000015",
            completion: "0.0000075",
            input_cache_read: "0.000000375",
          },
          top_provider: { max_completion_tokens: 32768 },
        },
        {
          id: "test/fast",
          pricing: {
            prompt: "invalid",
            completion: "0.0000008",
          },
        },
      ],
      "2026-12-18T06:00:00.000Z"
    );

    assert.equal(updatedCount, 1);
    assert.equal(next.source, "openrouter-live-sync");
    assert.equal(next.models[0].inputPer1M, 1.5);
    assert.equal(next.models[0].outputPer1M, 7.5);
    assert.equal(next.models[0].cachedInputPer1M, 0.375);
    assert.equal(next.models[0].contextWindow, 256000);
    assert.equal(next.models[0].notes, "Test flagship model");
    assert.equal(next.models[1].inputPer1M, 0.2);
  });
});
