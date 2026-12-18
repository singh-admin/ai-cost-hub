import {
  calculateModelCost,
  estimateTokens,
  formatTokens,
  formatUsd,
  rankModelsForWorkload,
} from "./pricing.js";

function initThemeToggle() {
  const btn = document.getElementById("tm-theme-toggle");
  if (!btn) return;
  const saved = localStorage.getItem("tm_theme");
  if (saved === "dark" || saved === "light") {
    document.documentElement.setAttribute("data-theme", saved);
  }
  const updateLabel = () => {
    const current = document.documentElement.getAttribute("data-theme");
    const isDark =
      current === "dark" ||
      (!current && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    btn.textContent = isDark ? "Light mode" : "Dark mode";
  };
  updateLabel();
  btn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const currentlyDark = current === "dark" || (!current && prefersDark);
    const next = currentlyDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("tm_theme", next);
    updateLabel();
  });
}

function getEmbeddedModels() {
  const el = document.getElementById("tm-models-data");
  if (!el || !el.textContent) return [];
  try {
    return JSON.parse(el.textContent);
  } catch {
    return [];
  }
}

function initWorkloadCalculator(models) {
  const root = document.getElementById("tm-calculator");
  if (!root || models.length === 0) return;

  const modelSelect = document.getElementById("calc-model");
  const inTokensEl = document.getElementById("calc-in-tokens");
  const outTokensEl = document.getElementById("calc-out-tokens");
  const reqPerDayEl = document.getElementById("calc-req-day");
  const cachedPctEl = document.getElementById("calc-cached-pct");
  const batchEl = document.getElementById("calc-batch");
  const copyBtn = document.getElementById("calc-copy-link");

  const kpiReq = document.getElementById("kpi-per-req");
  const kpiDay = document.getElementById("kpi-daily");
  const kpiMonth = document.getElementById("kpi-monthly");
  const kpiYear = document.getElementById("kpi-yearly");
  const kpiNote = document.getElementById("kpi-savings-note");
  const tbody = document.getElementById("calc-comparison-body");
  const highSpendBanner = document.getElementById("high-spend-tip");
  const rootPrefix = root.dataset.rootPrefix || "./";

  // Hydrate initial state from URL query params if provided.
  const params = new URLSearchParams(window.location.search);
  if (params.get("model") && modelSelect) {
    const match = models.find((m) => m.id === params.get("model"));
    if (match) modelSelect.value = match.id;
  }
  if (params.get("in") && inTokensEl) inTokensEl.value = params.get("in");
  if (params.get("out") && outTokensEl) outTokensEl.value = params.get("out");
  if (params.get("req") && reqPerDayEl) reqPerDayEl.value = params.get("req");
  if (params.get("cache") && cachedPctEl) cachedPctEl.value = params.get("cache");
  if (params.get("batch") === "1" && batchEl) batchEl.checked = true;

  const readInput = () => ({
    inputTokensPerReq: Number(inTokensEl?.value || 0),
    outputTokensPerReq: Number(outTokensEl?.value || 0),
    requestsPerDay: Number(reqPerDayEl?.value || 0),
    cachedInputPct: Number(cachedPctEl?.value || 0),
    useBatchApi: Boolean(batchEl?.checked),
  });

  const render = () => {
    const input = readInput();
    const selectedId = modelSelect ? modelSelect.value : models[0].id;
    const selectedModel = models.find((m) => m.id === selectedId) || models[0];
    const selectedCost = calculateModelCost(selectedModel, input);
    const ranked = rankModelsForWorkload(models, input, selectedModel.id);
    const maxMonthly = Math.max(...ranked.map((r) => r.monthlyUsd), 0.0001);

    if (kpiReq) kpiReq.textContent = formatUsd(selectedCost.perRequestUsd);
    if (kpiDay) kpiDay.textContent = formatUsd(selectedCost.dailyUsd);
    if (kpiMonth) kpiMonth.textContent = formatUsd(selectedCost.monthlyUsd);
    if (kpiYear) kpiYear.textContent = formatUsd(selectedCost.yearlyUsd);
    if (kpiNote) {
      const cheapest = ranked[0];
      if (selectedCost.savingsFromCacheAndBatchPct > 0.5) {
        kpiNote.textContent = `Cache/Batch saves ${selectedCost.savingsFromCacheAndBatchPct.toFixed(0)}% vs list rates. Cheapest option for this workload: ${cheapest.model.name} (${formatUsd(cheapest.monthlyUsd)}/mo).`;
      } else {
        kpiNote.textContent = `Cheapest option for this workload: ${cheapest.model.name} at ${formatUsd(cheapest.monthlyUsd)}/mo.`;
      }
    }

    if (highSpendBanner) {
      highSpendBanner.hidden = selectedCost.monthlyUsd < 350;
    }

    if (tbody) {
      tbody.innerHTML = ranked
        .map((row) => {
          const isBaseline = row.model.id === selectedModel.id;
          const barPct = Math.max(4, Math.min(100, Math.round((row.monthlyUsd / maxMonthly) * 100)));
          const deltaLabel = isBaseline
            ? '<span class="pill">Selected</span>'
            : row.deltaVsBaselinePct < -1
              ? `<span class="pill pill-good">${row.deltaVsBaselinePct.toFixed(0)}% cheaper</span>`
              : row.deltaVsBaselinePct > 1
                ? `<span class="pill pill-warn">+${row.deltaVsBaselinePct.toFixed(0)}%</span>`
                : '<span class="pill">~Same</span>';

          return `<tr class="${isBaseline ? "is-baseline" : ""}">
            <td><a href="${rootPrefix}models/${row.model.id}/"><strong>${row.model.name}</strong></a><div class="small muted">${row.model.provider}</div></td>
            <td class="num">${formatUsd(row.model.inputPer1M)} / ${formatUsd(row.model.outputPer1M)}</td>
            <td class="num">${formatTokens(row.model.contextWindow)}</td>
            <td class="num">${formatUsd(row.dailyUsd)}</td>
            <td class="num"><strong>${formatUsd(row.monthlyUsd)}</strong></td>
            <td><span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${barPct}%"></span></span></td>
            <td>${deltaLabel}</td>
          </tr>`;
        })
        .join("");
    }
  };

  for (const el of [modelSelect, inTokensEl, outTokensEl, reqPerDayEl, cachedPctEl, batchEl]) {
    if (el) el.addEventListener("input", render);
    if (el) el.addEventListener("change", render);
  }

  root.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = btn.dataset.preset;
      root.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      if (preset === "support" && inTokensEl && outTokensEl && reqPerDayEl && cachedPctEl && batchEl) {
        inTokensEl.value = "1800";
        outTokensEl.value = "350";
        reqPerDayEl.value = "1200";
        cachedPctEl.value = "50";
        batchEl.checked = false;
      } else if (preset === "rag" && inTokensEl && outTokensEl && reqPerDayEl && cachedPctEl && batchEl) {
        inTokensEl.value = "8500";
        outTokensEl.value = "600";
        reqPerDayEl.value = "500";
        cachedPctEl.value = "40";
        batchEl.checked = false;
      } else if (preset === "coding" && inTokensEl && outTokensEl && reqPerDayEl && cachedPctEl && batchEl) {
        inTokensEl.value = "12000";
        outTokensEl.value = "1500";
        reqPerDayEl.value = "180";
        cachedPctEl.value = "70";
        batchEl.checked = false;
      } else if (preset === "batch" && inTokensEl && outTokensEl && reqPerDayEl && cachedPctEl && batchEl) {
        inTokensEl.value = "2500";
        outTokensEl.value = "400";
        reqPerDayEl.value = "10000";
        cachedPctEl.value = "20";
        batchEl.checked = true;
      }
      render();
    });
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const next = new URL(window.location.href);
      if (modelSelect) next.searchParams.set("model", modelSelect.value);
      if (inTokensEl) next.searchParams.set("in", inTokensEl.value);
      if (outTokensEl) next.searchParams.set("out", outTokensEl.value);
      if (reqPerDayEl) next.searchParams.set("req", reqPerDayEl.value);
      if (cachedPctEl) next.searchParams.set("cache", cachedPctEl.value);
      next.searchParams.set("batch", batchEl?.checked ? "1" : "0");
      try {
        await navigator.clipboard.writeText(next.toString());
        copyBtn.textContent = "Link copied!";
        setTimeout(() => {
          copyBtn.textContent = "Copy shareable scenario link";
        }, 1800);
      } catch {
        window.history.replaceState({}, "", next.toString());
      }
    });
  }

  render();
}

function initTokenCounter(models) {
  const root = document.getElementById("tm-token-counter");
  if (!root || models.length === 0) return;

  const textarea = document.getElementById("tc-input");
  const expectedOutEl = document.getElementById("tc-expected-out");
  const runsEl = document.getElementById("tc-runs");
  const kpiTokens = document.getElementById("tc-tokens");
  const kpiWords = document.getElementById("tc-words");
  const kpiChars = document.getElementById("tc-chars");
  const kpiBytes = document.getElementById("tc-bytes");
  const tbody = document.getElementById("tc-cost-body");
  const rootPrefix = root.dataset.rootPrefix || "../";

  const SAMPLES = {
    prompt:
      "You are an expert customer support triage assistant. Classify the user message into one of: billing, bug_report, feature_request, or account_access. Return valid JSON with keys: category, urgency (1-5), summary, and suggested_reply.",
    rag:
      "Context Document [1]: TokenMeter updates LLM pricing daily from open model registries. Prompt caching reduces repeated system-instruction input cost by up to 90% on Anthropic Claude and 75% on OpenAI GPT-4.1.\n\nQuestion: How much does prompt caching save for a 10,000-token RAG pipeline running 500 times a day?",
    code:
      "export function calculateMonthlySpend(inputTokens: number, outputTokens: number, requestsPerDay: number, inputRate: number, outputRate: number): number {\n  const perRequest = (inputTokens / 1e6) * inputRate + (outputTokens / 1e6) * outputRate;\n  return Number((perRequest * requestsPerDay * 30).toFixed(2));\n}",
  };

  const render = () => {
    const text = textarea ? textarea.value : "";
    const est = estimateTokens(text);
    const outTokens = Math.max(0, Number(expectedOutEl?.value || 0));
    const runs = Math.max(1, Number(runsEl?.value || 1000));

    if (kpiTokens) kpiTokens.textContent = est.estimatedTokens.toLocaleString("en-US");
    if (kpiWords) kpiWords.textContent = est.words.toLocaleString("en-US");
    if (kpiChars) kpiChars.textContent = est.characters.toLocaleString("en-US");
    if (kpiBytes) kpiBytes.textContent = `${est.bytes.toLocaleString("en-US")} B`;

    if (tbody) {
      const sorted = models
        .map((model) => {
          const single = calculateModelCost(model, {
            inputTokensPerReq: est.estimatedTokens,
            outputTokensPerReq: outTokens,
            requestsPerDay: 1,
            cachedInputPct: 0,
            useBatchApi: false,
          });
          return {
            model,
            singleUsd: single.perRequestUsd,
            batchUsd: single.perRequestUsd * runs,
          };
        })
        .sort((a, b) => a.batchUsd - b.batchUsd);

      tbody.innerHTML = sorted
        .map(
          (row) => `<tr>
          <td><a href="${rootPrefix}models/${row.model.id}/"><strong>${row.model.name}</strong></a> <span class="small muted">(${row.model.provider})</span></td>
          <td class="num">${formatUsd(row.model.inputPer1M)}</td>
          <td class="num">${formatUsd(row.model.outputPer1M)}</td>
          <td class="num">${formatUsd(row.singleUsd)}</td>
          <td class="num"><strong>${formatUsd(row.batchUsd)}</strong></td>
        </tr>`
        )
        .join("");
    }
  };

  root.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sample;
      if (textarea && key && SAMPLES[key]) {
        textarea.value = SAMPLES[key];
        render();
      }
    });
  });

  for (const el of [textarea, expectedOutEl, runsEl]) {
    if (el) el.addEventListener("input", render);
  }
  render();
}

function initDirectoryFilter() {
  const root = document.getElementById("tm-directory");
  if (!root) return;
  const searchEl = document.getElementById("dir-search");
  const providerEl = document.getElementById("dir-provider");
  const categoryEl = document.getElementById("dir-category");
  const rows = Array.from(root.querySelectorAll("tbody tr"));
  const countEl = document.getElementById("dir-count");

  const filter = () => {
    const q = (searchEl?.value || "").trim().toLowerCase();
    const prov = providerEl?.value || "all";
    const cat = categoryEl?.value || "all";
    let visible = 0;

    for (const row of rows) {
      const hay = (row.dataset.search || "").toLowerCase();
      const rowProv = row.dataset.provider || "";
      const rowCat = row.dataset.category || "";
      const show =
        (!q || hay.includes(q)) &&
        (prov === "all" || rowProv === prov) &&
        (cat === "all" || rowCat === cat);
      row.hidden = !show;
      if (show) visible += 1;
    }
    if (countEl) {
      countEl.textContent = `Showing ${visible} of ${rows.length} models`;
    }
  };

  for (const el of [searchEl, providerEl, categoryEl]) {
    if (el) {
      el.addEventListener("input", filter);
      el.addEventListener("change", filter);
    }
  }
  filter();
}

function initPairComparator(models) {
  const root = document.getElementById("tm-pair-compare");
  if (!root || models.length === 0) return;

  const modelA = models.find((m) => m.id === root.dataset.modelA);
  const modelB = models.find((m) => m.id === root.dataset.modelB);
  if (!modelA || !modelB) return;

  const inEl = document.getElementById("pair-in");
  const outEl = document.getElementById("pair-out");
  const reqEl = document.getElementById("pair-req");
  const costAEl = document.getElementById("pair-cost-a");
  const costBEl = document.getElementById("pair-cost-b");
  const verdictEl = document.getElementById("pair-verdict");

  const render = () => {
    const workload = {
      inputTokensPerReq: Number(inEl?.value || 0),
      outputTokensPerReq: Number(outEl?.value || 0),
      requestsPerDay: Number(reqEl?.value || 0),
      cachedInputPct: 0,
      useBatchApi: false,
    };
    const resA = calculateModelCost(modelA, workload);
    const resB = calculateModelCost(modelB, workload);

    if (costAEl) costAEl.textContent = `${formatUsd(resA.monthlyUsd)} / mo`;
    if (costBEl) costBEl.textContent = `${formatUsd(resB.monthlyUsd)} / mo`;

    if (verdictEl) {
      if (Math.abs(resA.monthlyUsd - resB.monthlyUsd) < 0.01) {
        verdictEl.textContent = `${modelA.name} and ${modelB.name} cost virtually the same for this workload.`;
      } else {
        const cheaper = resA.monthlyUsd < resB.monthlyUsd ? modelA : modelB;
        const pricier = resA.monthlyUsd < resB.monthlyUsd ? modelB : modelA;
        const diff = Math.abs(resA.monthlyUsd - resB.monthlyUsd);
        const maxCost = Math.max(resA.monthlyUsd, resB.monthlyUsd);
        const pct = maxCost > 0 ? Math.round((diff / maxCost) * 100) : 0;
        verdictEl.textContent = `${cheaper.name} saves ${formatUsd(diff)}/month (${pct}% less) compared to ${pricier.name} on this workload.`;
      }
    }
  };

  for (const el of [inEl, outEl, reqEl]) {
    if (el) el.addEventListener("input", render);
  }
  render();
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  const models = getEmbeddedModels();
  initWorkloadCalculator(models);
  initTokenCounter(models);
  initDirectoryFilter();
  initPairComparator(models);
});
