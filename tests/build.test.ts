import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildSite } from "../scripts/build.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

describe("static site build", () => {
  it("generates all calculator, model, comparison, policy, and SEO files", async () => {
    const summary = await buildSite(rootDir);

    assert.ok(summary.pageCount >= 40, `Expected >=40 pages, got ${summary.pageCount}`);
    assert.ok(summary.routes.includes("/"));
    assert.ok(summary.routes.includes("/token-counter/"));
    assert.ok(summary.routes.includes("/models/"));
    assert.ok(summary.routes.includes("/models/gpt-4o/"));
    assert.ok(summary.routes.includes("/compare/gpt-4o-vs-claude-sonnet-4/"));
    assert.ok(summary.routes.includes("/privacy-policy/"));
    assert.ok(summary.routes.includes("/terms/"));
    assert.ok(summary.routes.includes("/about/"));
    assert.ok(summary.routes.includes("/contact/"));

    const homeHtml = await readFile(path.join(summary.distDir, "index.html"), "utf8");
    assert.ok(homeHtml.includes("AI API Cost Calculator"));
    assert.ok(homeHtml.includes('id="tm-models-data"'));
    assert.ok(homeHtml.includes('rel="canonical"'));

    const sitemap = await readFile(path.join(summary.distDir, "sitemap.xml"), "utf8");
    assert.ok(sitemap.includes("/models/claude-sonnet-4/"));
    assert.ok(sitemap.includes("/compare/gpt-4o-vs-claude-sonnet-4/"));

    const robots = await readFile(path.join(summary.distDir, "robots.txt"), "utf8");
    assert.ok(robots.includes("Sitemap:"));

    await access(path.join(summary.distDir, "assets", "pricing.js"));
    await access(path.join(summary.distDir, "assets", "app.js"));
    await access(path.join(summary.distDir, "assets", "styles.css"));

    // Verify stripped browser pricing module parses cleanly as ESM in Node.
    const pricingMod = await import(path.join(summary.distDir, "assets", "pricing.js"));
    assert.equal(typeof pricingMod.calculateModelCost, "function");
    assert.equal(typeof pricingMod.estimateTokens, "function");
  });
});
