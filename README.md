# TokenMeter — Automated AI API Cost Calculator & LLM Pricing Hub

TokenMeter is a zero-dependency static web application designed for steady search traffic, low maintenance, and built-in AdSense + affiliate monetization.

## What Makes It Automated

1. **Daily Automated Pricing Sync (`.github/workflows/daily-sync.yml`)**  
   A scheduled GitHub Action runs `npm run sync` every day at `06:00 UTC`, pulls live per-token pricing and context limits from OpenRouter's public API (`https://openrouter.ai/api/v1/models`), updates `src/data/models.json`, rebuilds, and commits changes automatically.
2. **Programmatic SEO Pages (`scripts/build.ts`)**  
   Every build generates static HTML pages with canonical tags, OpenGraph metadata, JSON-LD structured data, `sitemap.xml`, and `robots.txt`:
   - `/` — Interactive AI API Cost & Monthly Budget Calculator
   - `/token-counter/` — Browser-local Prompt Token Counter & Cost Estimator
   - `/models/` — Filterable LLM Pricing Directory
   - `/models/<slug>/` — Individual pricing & scenario pages for every tracked model
   - `/compare/<a-vs-b>/` — Side-by-side comparison pages for high-intent model pairs
   - `/about/`, `/privacy-policy/`, `/terms/`, `/contact/` — AdSense-required trust & policy pages
3. **Zero Server Cost**  
   All calculations run client-side in `dist/assets/pricing.js` (stripped directly from `src/lib/pricing.ts`). Host `dist/` for free on **Cloudflare Pages**, **Vercel**, **Netlify**, or **GitHub Pages**.

## Local Commands

```bash
npm test      # Run unit & build integration tests
npm run sync  # Fetch latest model pricing (falls back safely if offline)
npm run build # Build static site into ./dist
npm run preview # Serve ./dist locally on http://127.0.0.1:4173
```

## Turning On Real Monetization (Step-by-Step)

1. **Deploy with a Custom Domain**  
   Push this folder to a GitHub repository and connect it to Cloudflare Pages (`Build command: npm run build`, `Output directory: dist`) with a custom `.com` / `.dev` domain.
2. **Configure Site URL & AdSense**  
   Set environment variables in your host (or edit `src/config/site.ts`):
   - `SITE_URL=https://yourdomain.com`
   - `ADSENSE_CLIENT_ID=ca-pub-xxxxxxxxxxxxxxxx`
   - `ADSENSE_SLOT_TOP=...`, `ADSENSE_SLOT_MID=...`, `ADSENSE_SLOT_FOOTER=...`
   - `CONTACT_EMAIL=hello@yourdomain.com`
   When `ADSENSE_CLIENT_ID` is set, the build automatically adds the AdSense `<script>`, activates ad units, and generates `dist/ads.txt`.
3. **Add Your Affiliate Referral Links**  
   Update the `affiliates.partners` URLs in `src/config/site.ts` with your real referral links (OpenRouter, RunPod, DigitalOcean, etc.).
4. **Submit Sitemap**  
   Submit `https://yourdomain.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools so all model and comparison pages get indexed quickly.
