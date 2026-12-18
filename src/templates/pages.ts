import { siteConfig } from "../config/site.ts";
import {
  calculateModelCost,
  formatTokens,
  formatUsd,
  type ModelSpec,
} from "../lib/pricing.ts";
import {
  escapeHtml,
  renderAdSlot,
  renderLayout,
  renderPartnerSection,
} from "./layout.ts";

export interface ComparisonPair {
  slug: string;
  modelA: ModelSpec;
  modelB: ModelSpec;
}

const CURATED_PAIR_IDS: Array<[string, string]> = [
  ["gpt-4o", "claude-sonnet-4"],
  ["gpt-4o", "gemini-2-5-pro"],
  ["gpt-4o-mini", "gemini-2-5-flash"],
  ["gpt-4o-mini", "deepseek-v3"],
  ["claude-sonnet-4", "gemini-2-5-pro"],
  ["claude-sonnet-4", "deepseek-v3"],
  ["claude-opus-4", "claude-sonnet-4"],
  ["claude-3-5-haiku", "gpt-4o-mini"],
  ["claude-3-5-haiku", "gemini-2-5-flash"],
  ["o3-mini", "deepseek-r1"],
  ["gemini-2-5-pro", "deepseek-r1"],
  ["gemini-2-0-flash", "llama-3-3-70b"],
  ["gpt-4-1", "claude-sonnet-4"],
  ["gpt-4-1-mini", "gemini-2-5-flash"],
  ["deepseek-v3", "llama-3-3-70b"],
  ["deepseek-r1", "qwen-qwq-32b"],
  ["grok-3-beta", "claude-sonnet-4"],
  ["mistral-large-2", "gpt-4-1"],
  ["qwen-2-5-72b", "llama-3-3-70b"],
  ["gemini-2-5-flash", "deepseek-v3"],
];

export function getComparisonPairs(models: ModelSpec[]): ComparisonPair[] {
  const byId = new Map(models.map((m) => [m.id, m]));
  const pairs: ComparisonPair[] = [];
  for (const [idA, idB] of CURATED_PAIR_IDS) {
    const modelA = byId.get(idA);
    const modelB = byId.get(idB);
    if (modelA && modelB) {
      pairs.push({
        slug: `${modelA.id}-vs-${modelB.id}`,
        modelA,
        modelB,
      });
    }
  }
  return pairs;
}

export function renderHomePage(
  models: ModelSpec[],
  pairs: ComparisonPair[],
  lastSyncedAt: string
): string {
  const syncDate = lastSyncedAt.slice(0, 10);
  const modelOptions = models
    .map(
      (m) =>
        `<option value="${escapeHtml(m.id)}"${m.id === "gpt-4o" ? " selected" : ""}>${escapeHtml(m.name)} (${escapeHtml(m.provider)} · $${m.inputPer1M}/$${m.outputPer1M} per 1M)</option>`
    )
    .join("\n");

  const featuredPairsHtml = pairs
    .slice(0, 8)
    .map(
      (p) =>
        `<a class="btn-secondary" href="./compare/${escapeHtml(p.slug)}/">${escapeHtml(p.modelA.name)} vs ${escapeHtml(p.modelB.name)}</a>`
    )
    .join("\n");

  const faqs = [
    {
      q: "How is LLM API cost calculated?",
      a: "Most providers bill separately for input tokens (prompts, system instructions, retrieved context) and output tokens (generated answers) per 1 million tokens. Cached input tokens and asynchronous Batch API calls can cut costs by 50% to 90%.",
    },
    {
      q: "How often is model pricing updated?",
      a: `Pricing data is synchronized automatically every day from open model registries and verified against baseline provider schedules. Last synced: ${syncDate}.`,
    },
    {
      q: "When does self-hosting an open-weights model beat API pricing?",
      a: "If you spend under $300/month, serverless pay-per-token APIs are almost always cheaper because you pay $0 when idle. Above $400–$800/month of steady, high-utilization traffic, renting dedicated cloud GPUs for models like Llama 3.3 70B or Qwen 2.5 can lower cost per token.",
    },
  ];

  const faqHtml = faqs
    .map(
      (item) => `<div class="faq-item">
        <h3>${escapeHtml(item.q)}</h3>
        <p>${escapeHtml(item.a)}</p>
      </div>`
    )
    .join("\n");

  const bodyHtml = `
  <section class="hero">
    <span class="hero-badge">Auto-synced pricing · Updated ${escapeHtml(syncDate)}</span>
    <h1>AI API Cost Calculator &amp; LLM Pricing Comparator</h1>
    <p class="lead">
      Estimate your exact daily, monthly, and yearly AI API bill across ${models.length} leading models—including prompt caching and Batch API discounts—before you deploy.
    </p>
  </section>

  <section id="tm-calculator" class="card stack" data-root-prefix="./">
    <div class="preset-row">
      <span class="preset-label">Workload presets:</span>
      <button class="chip-btn is-active" type="button" data-preset="support">Support Chatbot</button>
      <button class="chip-btn" type="button" data-preset="rag">RAG Search App</button>
      <button class="chip-btn" type="button" data-preset="coding">Coding Agent</button>
      <button class="chip-btn" type="button" data-preset="batch">High-Volume Batch</button>
    </div>

    <div class="controls-grid">
      <div class="field">
        <label for="calc-model">Baseline Model</label>
        <select id="calc-model">${modelOptions}</select>
      </div>
      <div class="field">
        <label for="calc-in-tokens">Input Tokens / Request</label>
        <input id="calc-in-tokens" type="number" min="0" step="100" value="1800" />
      </div>
      <div class="field">
        <label for="calc-out-tokens">Output Tokens / Request</label>
        <input id="calc-out-tokens" type="number" min="0" step="50" value="350" />
      </div>
      <div class="field">
        <label for="calc-req-day">Requests / Day</label>
        <input id="calc-req-day" type="number" min="0" step="50" value="1200" />
      </div>
      <div class="field">
        <label for="calc-cached-pct">Cached Input (%)</label>
        <input id="calc-cached-pct" type="number" min="0" max="100" step="5" value="50" />
      </div>
      <div class="checkbox-row">
        <input id="calc-batch" type="checkbox" />
        <label for="calc-batch">Use Batch API (50% off where supported)</label>
      </div>
    </div>

    <div class="grid-4">
      <div class="kpi-card">
        <div class="kpi-label">Per Request</div>
        <div id="kpi-per-req" class="kpi-value">$0.00</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Daily Cost</div>
        <div id="kpi-daily" class="kpi-value">$0.00</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Monthly (30d)</div>
        <div id="kpi-monthly" class="kpi-value">$0.00</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Yearly (365d)</div>
        <div id="kpi-yearly" class="kpi-value">$0.00</div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
      <p id="kpi-savings-note" class="small muted" style="margin:0"></p>
      <button id="calc-copy-link" class="btn-secondary" type="button">Copy shareable scenario link</button>
    </div>

    <div id="high-spend-tip" class="card partner-box" hidden>
      <strong>Spending over $350/month?</strong>
      <span class="small muted"> Consider routing simple requests to fast models (like GPT-4o mini or Gemini 2.5 Flash) or evaluating dedicated GPU pods below.</span>
    </div>
  </section>

  ${renderAdSlot("midContent")}

  <section class="card stack">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:1rem;flex-wrap:wrap">
      <div>
        <h2>All Models Ranked for Your Workload</h2>
        <p class="small muted" style="margin:0">Click any model name for full pricing tiers, cached rates, and alternatives.</p>
      </div>
      <a class="btn-secondary" href="./token-counter/">Count tokens from prompt text &rarr;</a>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th class="num">In / Out ($ per 1M)</th>
            <th class="num">Context</th>
            <th class="num">Daily</th>
            <th class="num">Monthly</th>
            <th>Relative Cost</th>
            <th>vs Baseline</th>
          </tr>
        </thead>
        <tbody id="calc-comparison-body"></tbody>
      </table>
    </div>
  </section>

  <section class="card stack">
    <h2>Popular Side-by-Side Model Comparisons</h2>
    <div style="display:flex;flex-wrap:wrap;gap:0.6rem">
      ${featuredPairsHtml}
    </div>
  </section>

  ${renderPartnerSection()}

  <section class="card">
    <h2>Frequently Asked Questions</h2>
    ${faqHtml}
  </section>`;

  return renderLayout({
    title: `${siteConfig.name} — AI API Cost Calculator & Live LLM Pricing (${syncDate})`,
    description: siteConfig.description,
    routePath: "/",
    rootPrefix: "./",
    activeNav: "calculator",
    embeddedModels: models,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: `${siteConfig.name} AI API Cost Calculator`,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Any",
        url: siteConfig.siteUrl,
        description: siteConfig.description,
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    bodyHtml,
  });
}

export function renderTokenCounterPage(models: ModelSpec[], lastSyncedAt: string): string {
  const syncDate = lastSyncedAt.slice(0, 10);
  const bodyHtml = `
  <section class="hero">
    <div class="breadcrumb"><a href="../">Home</a> / Token Counter</div>
    <h1>Free LLM Token Counter &amp; Prompt Cost Estimator</h1>
    <p class="lead">
      Paste any prompt, JSON payload, or code snippet to estimate token count locally in your browser and see the exact cost across ${models.length} AI models. Nothing leaves your device.
    </p>
  </section>

  <section id="tm-token-counter" class="card stack" data-root-prefix="../">
    <div class="preset-row">
      <span class="preset-label">Load sample:</span>
      <button class="chip-btn" type="button" data-sample="prompt">System Prompt</button>
      <button class="chip-btn" type="button" data-sample="rag">RAG Context</button>
      <button class="chip-btn" type="button" data-sample="code">TypeScript Code</button>
    </div>

    <div class="field">
      <label for="tc-input">Your Prompt or Document Text</label>
      <textarea id="tc-input" placeholder="Paste your prompt, system instructions, or document text here...">You are a concise AI assistant. Summarize the key takeaways from the text below in 3 bullet points.</textarea>
    </div>

    <div class="grid-2">
      <div class="field">
        <label for="tc-expected-out">Expected Output Tokens per Call</label>
        <input id="tc-expected-out" type="number" min="0" step="50" value="300" />
      </div>
      <div class="field">
        <label for="tc-runs">Number of Runs to Estimate</label>
        <input id="tc-runs" type="number" min="1" step="100" value="1000" />
      </div>
    </div>

    <div class="grid-4">
      <div class="kpi-card">
        <div class="kpi-label">Estimated Tokens</div>
        <div id="tc-tokens" class="kpi-value">0</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Words</div>
        <div id="tc-words" class="kpi-value">0</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Characters</div>
        <div id="tc-chars" class="kpi-value">0</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">UTF-8 Size</div>
        <div id="tc-bytes" class="kpi-value">0 B</div>
      </div>
    </div>
  </section>

  ${renderAdSlot("midContent")}

  <section class="card stack">
    <h2>Estimated Prompt Cost by Model (Updated ${escapeHtml(syncDate)})</h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th class="num">Input / 1M</th>
            <th class="num">Output / 1M</th>
            <th class="num">1 Run</th>
            <th class="num">Batch Total</th>
          </tr>
        </thead>
        <tbody id="tc-cost-body"></tbody>
      </table>
    </div>
  </section>`;

  return renderLayout({
    title: `LLM Token Counter & Prompt Cost Estimator | ${siteConfig.name}`,
    description:
      "Count tokens for GPT-4o, Claude Sonnet 4, Gemini 2.5, and DeepSeek prompts instantly in your browser and compare per-run and per-1,000-run API costs.",
    routePath: "/token-counter/",
    rootPrefix: "../",
    activeNav: "tokens",
    embeddedModels: models,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: `${siteConfig.name} Token Counter`,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Any",
        url: `${siteConfig.siteUrl}/token-counter/`,
      },
    ],
    bodyHtml,
  });
}

export function renderModelsDirectoryPage(
  models: ModelSpec[],
  pairs: ComparisonPair[],
  lastSyncedAt: string
): string {
  const syncDate = lastSyncedAt.slice(0, 10);
  const providers = Array.from(new Set(models.map((m) => m.provider))).sort();

  const providerOpts = providers
    .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
    .join("\n");

  const rowsHtml = models
    .map(
      (m) => `<tr data-provider="${escapeHtml(m.provider)}" data-category="${escapeHtml(m.category)}" data-search="${escapeHtml(`${m.name} ${m.provider} ${m.category} ${m.notes}`)}">
        <td><a href="./${escapeHtml(m.id)}/"><strong>${escapeHtml(m.name)}</strong></a><div class="small muted">${escapeHtml(m.provider)}</div></td>
        <td><span class="pill">${escapeHtml(m.category)}</span></td>
        <td class="num">${formatUsd(m.inputPer1M)}</td>
        <td class="num">${formatUsd(m.outputPer1M)}</td>
        <td class="num">${formatUsd(m.cachedInputPer1M)}</td>
        <td class="num">${formatTokens(m.contextWindow)}</td>
        <td>${m.supportsReasoning ? "Reasoning " : ""}${m.supportsVision ? "Vision " : ""}${m.supportsTools ? "Tools" : ""}</td>
      </tr>`
    )
    .join("\n");

  const comparisonsList = pairs
    .map(
      (p) =>
        `<li><a href="../compare/${escapeHtml(p.slug)}/">${escapeHtml(p.modelA.name)} vs ${escapeHtml(p.modelB.name)} Pricing Comparison</a></li>`
    )
    .join("\n");

  const bodyHtml = `
  <section class="hero">
    <div class="breadcrumb"><a href="../">Home</a> / Models</div>
    <h1>AI Model API Pricing Directory (${escapeHtml(syncDate)})</h1>
    <p class="lead">
      Filter and compare per-1M-token rates, cached input pricing, context limits, and capabilities across major commercial and open-weights models.
    </p>
  </section>

  <section id="tm-directory" class="card stack">
    <div class="controls-grid">
      <div class="field">
        <label for="dir-search">Search Models</label>
        <input id="dir-search" type="search" placeholder="e.g. Claude, Flash, reasoning..." />
      </div>
      <div class="field">
        <label for="dir-provider">Provider</label>
        <select id="dir-provider">
          <option value="all">All Providers</option>
          ${providerOpts}
        </select>
      </div>
      <div class="field">
        <label for="dir-category">Category</label>
        <select id="dir-category">
          <option value="all">All Categories</option>
          <option value="flagship">Flagship</option>
          <option value="reasoning">Reasoning</option>
          <option value="fast">Fast / Budget</option>
          <option value="open-weights">Open Weights</option>
        </select>
      </div>
    </div>

    <div id="dir-count" class="small muted"></div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th>Tier</th>
            <th class="num">Input / 1M</th>
            <th class="num">Output / 1M</th>
            <th class="num">Cached / 1M</th>
            <th class="num">Context</th>
            <th>Capabilities</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  </section>

  <section class="card stack">
    <h2>Head-to-Head Cost Comparisons</h2>
    <ul class="grid-2" style="margin:0;padding-left:1.15rem">
      ${comparisonsList}
    </ul>
  </section>`;

  return renderLayout({
    title: `LLM API Pricing Directory (${syncDate}) | ${siteConfig.name}`,
    description:
      "Full directory of OpenAI, Anthropic, Google Gemini, DeepSeek, Meta Llama, Mistral, xAI Grok, and Qwen API pricing per 1M tokens.",
    routePath: "/models/",
    rootPrefix: "../",
    activeNav: "models",
    bodyHtml,
  });
}

export function renderModelDetailPage(
  model: ModelSpec,
  allModels: ModelSpec[],
  pairs: ComparisonPair[]
): string {
  const scenarios = [
    { label: "Small App (200 req/day · 1K in / 300 out)", inT: 1000, outT: 300, req: 200 },
    { label: "Growing SaaS (2,000 req/day · 2.5K in / 500 out)", inT: 2500, outT: 500, req: 2000 },
    { label: "High-Scale RAG (10,000 req/day · 6K in / 600 out)", inT: 6000, outT: 600, req: 10000 },
  ];

  const scenarioRows = scenarios
    .map((s) => {
      const standard = calculateModelCost(model, {
        inputTokensPerReq: s.inT,
        outputTokensPerReq: s.outT,
        requestsPerDay: s.req,
        cachedInputPct: 0,
        useBatchApi: false,
      });
      const cached = calculateModelCost(model, {
        inputTokensPerReq: s.inT,
        outputTokensPerReq: s.outT,
        requestsPerDay: s.req,
        cachedInputPct: 60,
        useBatchApi: false,
      });
      return `<tr>
        <td>${escapeHtml(s.label)}</td>
        <td class="num">${formatUsd(standard.dailyUsd)}</td>
        <td class="num"><strong>${formatUsd(standard.monthlyUsd)}</strong></td>
        <td class="num">${formatUsd(cached.monthlyUsd)}</td>
      </tr>`;
    })
    .join("\n");

  const refCost = (m: ModelSpec) => m.inputPer1M + m.outputPer1M * 0.4;
  const alternatives = allModels
    .filter((m) => m.id !== model.id && refCost(m) < refCost(model))
    .sort((a, b) => refCost(a) - refCost(b))
    .slice(0, 5);

  const altHtml =
    alternatives.length > 0
      ? `<ul>${alternatives
          .map(
            (a) =>
              `<li><a href="../${escapeHtml(a.id)}/"><strong>${escapeHtml(a.name)}</strong></a> (${escapeHtml(a.provider)}) &mdash; ${formatUsd(a.inputPer1M)} in / ${formatUsd(a.outputPer1M)} out per 1M</li>`
          )
          .join("\n")}</ul>`
      : `<p class="small muted">${escapeHtml(model.name)} is already among the lowest-cost models in our catalog.</p>`;

  const relatedPairs = pairs.filter(
    (p) => p.modelA.id === model.id || p.modelB.id === model.id
  );
  const relatedLinksHtml =
    relatedPairs.length > 0
      ? `<div style="display:flex;flex-wrap:wrap;gap:0.5rem">${relatedPairs
          .map(
            (p) =>
              `<a class="btn-secondary" href="../../compare/${escapeHtml(p.slug)}/">${escapeHtml(p.modelA.name)} vs ${escapeHtml(p.modelB.name)}</a>`
          )
          .join("\n")}</div>`
      : "";

  const faqs = [
    {
      q: `How much does ${model.name} API cost per 1 million tokens?`,
      a: `${model.name} (${model.provider}) costs ${formatUsd(model.inputPer1M)} per 1M input tokens and ${formatUsd(model.outputPer1M)} per 1M output tokens. Cached input reads cost ${formatUsd(model.cachedInputPer1M)} per 1M tokens.`,
    },
    {
      q: `What is the context window of ${model.name}?`,
      a: `${model.name} supports a ${formatTokens(model.contextWindow)} token context window with up to ${formatTokens(model.maxOutputTokens)} output tokens per response.`,
    },
  ];

  const bodyHtml = `
  <section class="hero">
    <div class="breadcrumb"><a href="../../">Home</a> / <a href="../">Models</a> / ${escapeHtml(model.name)}</div>
    <span class="hero-badge">${escapeHtml(model.provider)} · Updated ${escapeHtml(model.updatedAt)}</span>
    <h1>${escapeHtml(model.name)} API Pricing &amp; Cost Calculator</h1>
    <p class="lead">${escapeHtml(model.notes)}</p>
  </section>

  <section class="grid-4">
    <div class="kpi-card">
      <div class="kpi-label">Input / 1M Tokens</div>
      <div class="kpi-value">${formatUsd(model.inputPer1M)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Output / 1M Tokens</div>
      <div class="kpi-value">${formatUsd(model.outputPer1M)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Cached Input / 1M</div>
      <div class="kpi-value">${formatUsd(model.cachedInputPer1M)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Context Window</div>
      <div class="kpi-value">${formatTokens(model.contextWindow)}</div>
    </div>
  </section>

  <section class="card stack">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
      <h2>Estimated Monthly Cost Scenarios</h2>
      <a class="btn-primary" href="../../?model=${encodeURIComponent(model.id)}">Open in Full Calculator &rarr;</a>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Traffic Scenario</th>
            <th class="num">Daily</th>
            <th class="num">Monthly (List)</th>
            <th class="num">Monthly (60% Cached)</th>
          </tr>
        </thead>
        <tbody>${scenarioRows}</tbody>
      </table>
    </div>
  </section>

  ${renderAdSlot("midContent")}

  <section class="grid-2">
    <div class="card">
      <h2>Specifications</h2>
      <ul style="margin:0;padding-left:1.15rem">
        <li><strong>Provider:</strong> ${escapeHtml(model.provider)}</li>
        <li><strong>Tier:</strong> ${escapeHtml(model.category)}</li>
        <li><strong>Max Output:</strong> ${formatTokens(model.maxOutputTokens)} tokens</li>
        <li><strong>Batch Discount:</strong> ${model.batchDiscountPct > 0 ? `${model.batchDiscountPct}%` : "Not standard"}</li>
        <li><strong>Vision:</strong> ${model.supportsVision ? "Yes" : "No"} · <strong>Tools:</strong> ${model.supportsTools ? "Yes" : "No"} · <strong>Reasoning:</strong> ${model.supportsReasoning ? "Yes" : "No"}</li>
      </ul>
    </div>
    <div class="card">
      <h2>Lower-Cost Alternatives</h2>
      ${altHtml}
    </div>
  </section>

  ${
    relatedLinksHtml
      ? `<section class="card stack"><h2>Compare ${escapeHtml(model.name)}</h2>${relatedLinksHtml}</section>`
      : ""
  }

  <section class="card">
    <h2>${escapeHtml(model.name)} Pricing FAQ</h2>
    ${faqs
      .map(
        (f) => `<div class="faq-item"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`
      )
      .join("\n")}
  </section>`;

  return renderLayout({
    title: `${model.name} API Pricing & Cost Calculator | ${siteConfig.name}`,
    description: `${model.name} (${model.provider}) costs ${formatUsd(model.inputPer1M)}/1M input tokens and ${formatUsd(model.outputPer1M)}/1M output tokens. Calculate monthly API costs and compare alternatives.`,
    routePath: `/models/${model.id}/`,
    rootPrefix: "../../",
    activeNav: "models",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    bodyHtml,
  });
}

export function renderComparisonPage(
  pair: ComparisonPair,
  allModels: ModelSpec[]
): string {
  const { modelA, modelB } = pair;
  const sampleWorkload = {
    inputTokensPerReq: 2500,
    outputTokensPerReq: 500,
    requestsPerDay: 1000,
    cachedInputPct: 0,
    useBatchApi: false,
  };
  const costA = calculateModelCost(modelA, sampleWorkload);
  const costB = calculateModelCost(modelB, sampleWorkload);
  const cheaper = costA.monthlyUsd <= costB.monthlyUsd ? modelA : modelB;
  const diffUsd = Math.abs(costA.monthlyUsd - costB.monthlyUsd);

  const faqs = [
    {
      q: `Is ${modelA.name} cheaper than ${modelB.name}?`,
      a: `For a standard 1,000 requests/day workload (2,500 input + 500 output tokens), ${cheaper.name} is cheaper, saving ${formatUsd(diffUsd)} per month compared to the alternative.`,
    },
    {
      q: `Which has a larger context window: ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} offers ${formatTokens(modelA.contextWindow)} tokens while ${modelB.name} offers ${formatTokens(modelB.contextWindow)} tokens.`,
    },
  ];

  const bodyHtml = `
  <section class="hero">
    <div class="breadcrumb"><a href="../../">Home</a> / <a href="../../models/">Models</a> / ${escapeHtml(modelA.name)} vs ${escapeHtml(modelB.name)}</div>
    <h1>${escapeHtml(modelA.name)} vs ${escapeHtml(modelB.name)}: API Pricing &amp; Cost Comparison</h1>
    <p class="lead">
      Compare input, output, cached token rates, context limits, and monthly production costs for ${escapeHtml(modelA.name)} (${escapeHtml(modelA.provider)}) vs ${escapeHtml(modelB.name)} (${escapeHtml(modelB.provider)}).
    </p>
  </section>

  <section id="tm-pair-compare" class="card stack" data-model-a="${escapeHtml(modelA.id)}" data-model-b="${escapeHtml(modelB.id)}">
    <h2>Interactive Workload Cost Comparison</h2>
    <div class="controls-grid">
      <div class="field">
        <label for="pair-in">Input Tokens / Request</label>
        <input id="pair-in" type="number" min="0" step="100" value="2500" />
      </div>
      <div class="field">
        <label for="pair-out">Output Tokens / Request</label>
        <input id="pair-out" type="number" min="0" step="50" value="500" />
      </div>
      <div class="field">
        <label for="pair-req">Requests / Day</label>
        <input id="pair-req" type="number" min="0" step="50" value="1000" />
      </div>
    </div>

    <div class="grid-2">
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(modelA.name)} (${escapeHtml(modelA.provider)})</div>
        <div id="pair-cost-a" class="kpi-value">${formatUsd(costA.monthlyUsd)} / mo</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(modelB.name)} (${escapeHtml(modelB.provider)})</div>
        <div id="pair-cost-b" class="kpi-value">${formatUsd(costB.monthlyUsd)} / mo</div>
      </div>
    </div>
    <p id="pair-verdict" class="small" style="margin:0;font-weight:600"></p>
  </section>

  <section class="card stack">
    <h2>Side-by-Side Specs &amp; Token Rates</h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th class="num">${escapeHtml(modelA.name)}</th>
            <th class="num">${escapeHtml(modelB.name)}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Provider</td>
            <td class="num">${escapeHtml(modelA.provider)}</td>
            <td class="num">${escapeHtml(modelB.provider)}</td>
          </tr>
          <tr>
            <td>Input Price (per 1M tokens)</td>
            <td class="num">${formatUsd(modelA.inputPer1M)}</td>
            <td class="num">${formatUsd(modelB.inputPer1M)}</td>
          </tr>
          <tr>
            <td>Output Price (per 1M tokens)</td>
            <td class="num">${formatUsd(modelA.outputPer1M)}</td>
            <td class="num">${formatUsd(modelB.outputPer1M)}</td>
          </tr>
          <tr>
            <td>Cached Input (per 1M tokens)</td>
            <td class="num">${formatUsd(modelA.cachedInputPer1M)}</td>
            <td class="num">${formatUsd(modelB.cachedInputPer1M)}</td>
          </tr>
          <tr>
            <td>Context Window</td>
            <td class="num">${formatTokens(modelA.contextWindow)}</td>
            <td class="num">${formatTokens(modelB.contextWindow)}</td>
          </tr>
          <tr>
            <td>Max Output Tokens</td>
            <td class="num">${formatTokens(modelA.maxOutputTokens)}</td>
            <td class="num">${formatTokens(modelB.maxOutputTokens)}</td>
          </tr>
          <tr>
            <td>Batch API Discount</td>
            <td class="num">${modelA.batchDiscountPct}%</td>
            <td class="num">${modelB.batchDiscountPct}%</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  ${renderAdSlot("midContent")}
  ${renderPartnerSection()}

  <section class="card">
    <h2>FAQ</h2>
    ${faqs
      .map(
        (f) => `<div class="faq-item"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`
      )
      .join("\n")}
  </section>`;

  return renderLayout({
    title: `${modelA.name} vs ${modelB.name} Pricing Comparison | ${siteConfig.name}`,
    description: `Compare ${modelA.name} (${formatUsd(modelA.inputPer1M)}/${formatUsd(modelA.outputPer1M)}) vs ${modelB.name} (${formatUsd(modelB.inputPer1M)}/${formatUsd(modelB.outputPer1M)}) per 1M tokens and monthly API cost.`,
    routePath: `/compare/${pair.slug}/`,
    rootPrefix: "../../",
    activeNav: "compare",
    embeddedModels: allModels,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    bodyHtml,
  });
}

export function renderAboutPage(lastSyncedAt: string): string {
  const bodyHtml = `
  <section class="card prose">
    <h1>About ${escapeHtml(siteConfig.name)} &amp; Pricing Methodology</h1>
    <p>
      ${escapeHtml(siteConfig.name)} is a fast, client-side utility built for developers, founders, and AI teams who need accurate API budget forecasts before deploying LLM workflows.
    </p>
    <h2>How Pricing Data Stays Automated</h2>
    <p>
      Our pricing catalog is refreshed automatically on a daily schedule (last sync: <strong>${escapeHtml(lastSyncedAt.slice(0, 10))}</strong>) from public open model registries and checked against published provider rate cards for OpenAI, Anthropic, Google, DeepSeek, Meta, Mistral, xAI, and Qwen.
    </p>
    <h2>How Token Estimation Works</h2>
    <p>
      The <a href="../token-counter/">Token Counter</a> computes character, word, UTF-8 byte, and punctuation-density metrics entirely inside your browser. Your text is never transmitted to any server or logged. Because different providers use different BPE vocabularies (such as o200k_base, Claude, or SentencePiece), estimates are typically within 5–10% of exact API billing counts.
    </p>
  </section>`;

  return renderLayout({
    title: `About & Methodology | ${siteConfig.name}`,
    description: `How ${siteConfig.name} automates daily AI model pricing updates and estimates prompt token counts privately in your browser.`,
    routePath: "/about/",
    rootPrefix: "../",
    activeNav: "about",
    bodyHtml,
  });
}

export function renderPrivacyPage(): string {
  const bodyHtml = `
  <section class="card prose">
    <h1>Privacy Policy</h1>
    <p>Last updated: December 18, 2026</p>
    <p>
      ${escapeHtml(siteConfig.name)} operates as a static web application. All calculator inputs and prompt text entered into our Token Counter are processed strictly inside your web browser and are never transmitted to or stored on our servers.
    </p>
    <h2>Cookies &amp; Advertising (Google AdSense)</h2>
    <p>
      We may display third-party advertisements served by Google AdSense or partner networks to keep these tools free. Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites.
    </p>
    <p>
      Users may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" rel="noopener noreferrer" target="_blank">Google Ads Settings</a> or <a href="https://www.aboutads.info/choices/" rel="noopener noreferrer" target="_blank">aboutads.info</a>.
    </p>
    <h2>Affiliate Disclosure</h2>
    <p>
      Some outbound partner recommendations on ${escapeHtml(siteConfig.name)} are affiliate or referral links. Clicking those links may earn us a commission at no extra cost to you. Pricing calculations and model rankings are strictly mathematical and never influenced by partner relationships.
    </p>
    <h2>Contact</h2>
    <p>
      For privacy inquiries, email <a href="mailto:${escapeHtml(siteConfig.contactEmail)}">${escapeHtml(siteConfig.contactEmail)}</a>.
    </p>
  </section>`;

  return renderLayout({
    title: `Privacy Policy | ${siteConfig.name}`,
    description: `Privacy policy, local browser processing guarantee, and Google AdSense cookie disclosure for ${siteConfig.name}.`,
    routePath: "/privacy-policy/",
    rootPrefix: "../",
    bodyHtml,
  });
}

export function renderTermsPage(): string {
  const bodyHtml = `
  <section class="card prose">
    <h1>Terms of Use</h1>
    <p>Last updated: December 18, 2026</p>
    <p>
      ${escapeHtml(siteConfig.name)} provides AI API pricing tables, token estimates, and cost calculators for informational and planning purposes only.
    </p>
    <h2>No Pricing Warranty</h2>
    <p>
      AI providers frequently update token rates, regional pricing, caching rules, and batch discounts. Always verify final billing terms on your provider's official invoice or pricing page before making financial commitments.
    </p>
    <h2>Acceptable Use</h2>
    <p>
      You may use the calculators freely for personal or commercial budgeting. Automated scraping designed to overload hosting infrastructure is prohibited.
    </p>
  </section>`;

  return renderLayout({
    title: `Terms of Use | ${siteConfig.name}`,
    description: `Terms of use and pricing disclaimer for ${siteConfig.name}.`,
    routePath: "/terms/",
    rootPrefix: "../",
    bodyHtml,
  });
}

export function renderContactPage(): string {
  const bodyHtml = `
  <section class="card prose">
    <h1>Contact ${escapeHtml(siteConfig.name)}</h1>
    <p>
      Spotted an outdated rate card, want a new model added to the daily sync, or interested in sponsorship? Reach out directly:
    </p>
    <ul>
      <li><strong>Email:</strong> <a href="mailto:${escapeHtml(siteConfig.contactEmail)}">${escapeHtml(siteConfig.contactEmail)}</a></li>
      <li><strong>Pricing Corrections:</strong> Include the provider name, model ID, and official pricing link.</li>
    </ul>
  </section>`;

  return renderLayout({
    title: `Contact | ${siteConfig.name}`,
    description: `Contact ${siteConfig.name} for model pricing corrections, feedback, or partnership inquiries.`,
    routePath: "/contact/",
    rootPrefix: "../",
    bodyHtml,
  });
}

export function renderNotFoundPage(): string {
  const bodyHtml = `
  <section class="card prose">
    <h1>Page Not Found (404)</h1>
    <p>The page you requested does not exist or moved.</p>
    <p><a class="btn-primary" href="/">Back to Cost Calculator</a></p>
  </section>`;

  return renderLayout({
    title: `Page Not Found | ${siteConfig.name}`,
    description: "Page not found.",
    routePath: "/404.html",
    rootPrefix: "/",
    bodyHtml,
  });
}
