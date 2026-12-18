import { siteConfig } from "../config/site.ts";
import type { ModelSpec } from "../lib/pricing.ts";

export interface LayoutOptions {
  title: string;
  description: string;
  routePath: string;
  rootPrefix: string;
  activeNav?: "calculator" | "tokens" | "models" | "compare" | "about";
  embeddedModels?: ModelSpec[];
  jsonLd?: Record<string, unknown>[];
  bodyHtml: string;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

export function renderAdSlot(slotKey: "topBanner" | "midContent" | "footerBanner"): string {
  const { adsense } = siteConfig;
  const slotId = adsense.slots[slotKey];

  if (adsense.enabled && adsense.clientId) {
    return `<div class="ad-slot-wrap" aria-label="Advertisement">
      <ins class="adsbygoogle"
        style="display:block"
        data-ad-client="${escapeHtml(adsense.clientId)}"
        data-ad-slot="${escapeHtml(slotId)}"
        data-ad-format="auto"
        data-full-width-responsive="true"></ins>
      <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
    </div>`;
  }

  if (adsense.showPlaceholders || process.env.PREVIEW_AD_SLOTS === "1") {
    return `<div class="ad-slot-wrap">
      <div class="ad-slot-placeholder">AdSense Responsive Slot (${escapeHtml(slotKey)} · ${escapeHtml(slotId)})</div>
    </div>`;
  }

  return "";
}

export function renderPartnerSection(): string {
  const { affiliates } = siteConfig;
  if (!affiliates.enabled || affiliates.partners.length === 0) return "";

  const cards = affiliates.partners
    .map(
      (partner) => `<div class="card partner-box">
        <span class="pill">${escapeHtml(partner.badge)}</span>
        <h3 style="margin-top:0.55rem">${escapeHtml(partner.name)}</h3>
        <p class="small muted" style="margin:0 0 0.5rem"><strong>${escapeHtml(partner.tagline)}</strong></p>
        <p class="small muted" style="margin:0 0 0.85rem">${escapeHtml(partner.description)}</p>
        <a class="btn-secondary" href="${escapeHtml(partner.url)}" rel="sponsored noopener noreferrer" target="_blank">${escapeHtml(partner.ctaLabel)} &rarr;</a>
      </div>`
    )
    .join("\n");

  return `<section class="stack" aria-labelledby="partners-heading">
    <div>
      <h2 id="partners-heading">Optimize Your AI Spend</h2>
      <p class="small muted">${escapeHtml(affiliates.disclosureText)}</p>
    </div>
    <div class="grid-2">${cards}</div>
  </section>`;
}

export function renderLayout(options: LayoutOptions): string {
  const {
    title,
    description,
    routePath,
    rootPrefix,
    activeNav,
    embeddedModels,
    jsonLd = [],
    bodyHtml,
  } = options;

  const normalizedRoute = routePath.startsWith("/") ? routePath : `/${routePath}`;
  const canonicalUrl = `${siteConfig.siteUrl}${normalizedRoute}`;
  const adsenseHead =
    siteConfig.adsense.enabled && siteConfig.adsense.clientId
      ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(siteConfig.adsense.clientId)}" crossorigin="anonymous"></script>`
      : "";

  const jsonLdScripts = jsonLd
    .map(
      (item) =>
        `<script type="application/ld+json">${safeJsonForScript(item)}</script>`
    )
    .join("\n  ");

  const modelsScript = embeddedModels
    ? `<script id="tm-models-data" type="application/json">${safeJsonForScript(embeddedModels)}</script>`
    : "";

  const navAttr = (key: LayoutOptions["activeNav"]) =>
    activeNav === key ? ' aria-current="page"' : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:site_name" content="${escapeHtml(siteConfig.name)}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <link rel="stylesheet" href="${rootPrefix}assets/styles.css" />
  ${adsenseHead}
  ${jsonLdScripts}
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${rootPrefix}">
        <span class="brand-mark" aria-hidden="true">TM</span>
        <span>${escapeHtml(siteConfig.name)}</span>
      </a>
      <nav class="nav-links" aria-label="Main navigation">
        <a href="${rootPrefix}"${navAttr("calculator")}>Cost Calculator</a>
        <a href="${rootPrefix}token-counter/"${navAttr("tokens")}>Token Counter</a>
        <a href="${rootPrefix}models/"${navAttr("models")}>Model Pricing</a>
        <a href="${rootPrefix}about/"${navAttr("about")}>Methodology</a>
        <button id="tm-theme-toggle" class="theme-btn" type="button">Dark mode</button>
      </nav>
    </div>
  </header>

  <main>
    <div class="container stack">
      ${renderAdSlot("topBanner")}
      ${bodyHtml}
      ${renderAdSlot("footerBanner")}
    </div>
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div>
        <strong>${escapeHtml(siteConfig.name)}</strong> &mdash; ${escapeHtml(siteConfig.tagline)}.
        <div class="small" style="margin-top:0.3rem">
          All calculations run locally in your browser. Prompts are never sent to a server.
        </div>
      </div>
      <div class="footer-links">
        <a href="${rootPrefix}models/">All Models</a>
        <a href="${rootPrefix}token-counter/">Token Counter</a>
        <a href="${rootPrefix}about/">About</a>
        <a href="${rootPrefix}privacy-policy/">Privacy Policy</a>
        <a href="${rootPrefix}terms/">Terms</a>
        <a href="${rootPrefix}contact/">Contact</a>
      </div>
    </div>
  </footer>

  ${modelsScript}
  <script type="module" src="${rootPrefix}assets/app.js"></script>
</body>
</html>
`;
}
