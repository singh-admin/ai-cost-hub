import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../src/config/site.ts";
import { escapeHtml } from "../src/templates/layout.ts";
import {
  getComparisonPairs,
  renderAboutPage,
  renderComparisonPage,
  renderContactPage,
  renderModelDetailPage,
  renderModelsDirectoryPage,
  renderNotFoundPage,
  renderPrivacyPage,
  renderTermsPage,
  renderTokenCounterPage,
  renderHomePage,
} from "../src/templates/pages.ts";
import type { ModelsDataset } from "./sync-models.ts";

export interface BuildSummary {
  pageCount: number;
  routes: string[];
  distDir: string;
}

export async function buildSite(projectRoot?: string): Promise<BuildSummary> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = projectRoot ?? path.resolve(__dirname, "..");
  const srcDir = path.join(rootDir, "src");
  const distDir = path.join(rootDir, "dist");

  const rawModels = await readFile(path.join(srcDir, "data", "models.json"), "utf8");
  const dataset = JSON.parse(rawModels) as ModelsDataset;
  const models = dataset.models;
  const pairs = getComparisonPairs(models);

  await rm(distDir, { recursive: true, force: true });
  await mkdir(path.join(distDir, "assets"), { recursive: true });
  await mkdir(path.join(distDir, "data"), { recursive: true });

  // Transpile shared pricing logic once from TypeScript to browser-ready ESM JS.
  const pricingTs = await readFile(path.join(srcDir, "lib", "pricing.ts"), "utf8");
  const pricingJs = stripTypeScriptTypes(pricingTs, { mode: "strip" });
  await writeFile(path.join(distDir, "assets", "pricing.js"), pricingJs, "utf8");

  const stylesCss = await readFile(path.join(srcDir, "assets", "styles.css"), "utf8");
  await writeFile(path.join(distDir, "assets", "styles.css"), stylesCss, "utf8");

  const appJs = await readFile(path.join(srcDir, "assets", "app.js"), "utf8");
  await writeFile(path.join(distDir, "assets", "app.js"), appJs, "utf8");
  await writeFile(path.join(distDir, "data", "models.json"), rawModels, "utf8");

  const routes: string[] = [];

  async function emitPage(routePath: string, html: string): Promise<void> {
    const cleanRoute = routePath.replace(/^\/+/, "");
    const outFile = cleanRoute.endsWith(".html")
      ? path.join(distDir, cleanRoute)
      : path.join(distDir, cleanRoute, "index.html");
    await mkdir(path.dirname(outFile), { recursive: true });
    await writeFile(outFile, html, "utf8");
    if (!routePath.endsWith("404.html")) {
      routes.push(routePath);
    }
  }

  await emitPage("/", renderHomePage(models, pairs, dataset.lastSyncedAt));
  await emitPage("/token-counter/", renderTokenCounterPage(models, dataset.lastSyncedAt));
  await emitPage("/models/", renderModelsDirectoryPage(models, pairs, dataset.lastSyncedAt));

  for (const model of models) {
    await emitPage(`/models/${model.id}/`, renderModelDetailPage(model, models, pairs));
  }

  for (const pair of pairs) {
    await emitPage(`/compare/${pair.slug}/`, renderComparisonPage(pair, models));
  }

  await emitPage("/about/", renderAboutPage(dataset.lastSyncedAt));
  await emitPage("/privacy-policy/", renderPrivacyPage());
  await emitPage("/terms/", renderTermsPage());
  await emitPage("/contact/", renderContactPage());
  await emitPage("/404.html", renderNotFoundPage());

  const lastMod = dataset.lastSyncedAt.slice(0, 10);
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map(
    (route) => `  <url>
    <loc>${escapeHtml(`${siteConfig.siteUrl}${route}`)}</loc>
    <lastmod>${escapeHtml(lastMod)}</lastmod>
  </url>`
  )
  .join("\n")}
</urlset>
`;
  await writeFile(path.join(distDir, "sitemap.xml"), sitemapXml, "utf8");

  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${siteConfig.siteUrl}/sitemap.xml
`;
  await writeFile(path.join(distDir, "robots.txt"), robotsTxt, "utf8");

  if (siteConfig.adsense.enabled && siteConfig.adsense.clientId.startsWith("ca-pub-")) {
    const pubId = siteConfig.adsense.clientId.replace(/^ca-/, "");
    const adsTxt = `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
    await writeFile(path.join(distDir, "ads.txt"), adsTxt, "utf8");
  }

  return {
    pageCount: routes.length,
    routes,
    distDir,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const summary = await buildSite();
  console.log(`Built ${summary.pageCount} static pages into ${summary.distDir}`);
}
