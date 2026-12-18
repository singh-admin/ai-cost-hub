export interface AdSenseConfig {
  enabled: boolean;
  clientId: string;
  showPlaceholders: boolean;
  slots: {
    topBanner: string;
    midContent: string;
    footerBanner: string;
  };
}

export interface AffiliatePartner {
  id: string;
  name: string;
  tagline: string;
  description: string;
  ctaLabel: string;
  url: string;
  badge: string;
}

export interface SiteConfig {
  name: string;
  tagline: string;
  description: string;
  siteUrl: string;
  contactEmail: string;
  adsense: AdSenseConfig;
  affiliates: {
    enabled: boolean;
    disclosureText: string;
    partners: AffiliatePartner[];
  };
}

const envUrl = process.env.SITE_URL?.trim();
const envAdsenseClient = process.env.ADSENSE_CLIENT_ID?.trim() ?? "";

export const siteConfig: SiteConfig = {
  name: "TokenMeter",
  tagline: "AI Model Pricing, Token Counter & API Cost Calculator",
  description:
    "Compare live LLM API pricing per 1M tokens, estimate prompt token counts locally in your browser, and calculate daily or monthly AI API budgets across OpenAI, Anthropic, Google Gemini, DeepSeek, and open-weights models.",
  siteUrl: (envUrl && envUrl.length > 0 ? envUrl : "https://tokenmeter.example.com").replace(/\/+$/, ""),
  contactEmail: process.env.CONTACT_EMAIL?.trim() || "hello@tokenmeter.example.com",
  adsense: {
    // Set ADSENSE_CLIENT_ID=ca-pub-xxxxxxxxxxxxxxxx in env or replace "" below once approved.
    enabled: envAdsenseClient.startsWith("ca-pub-"),
    clientId: envAdsenseClient,
    // Keeps layout spacing visible during local preview before AdSense approval.
    showPlaceholders: false,
    slots: {
      topBanner: process.env.ADSENSE_SLOT_TOP?.trim() || "1000000001",
      midContent: process.env.ADSENSE_SLOT_MID?.trim() || "1000000002",
      footerBanner: process.env.ADSENSE_SLOT_FOOTER?.trim() || "1000000003",
    },
  },
  affiliates: {
    enabled: true,
    disclosureText:
      "Partner links below may earn a referral commission at no extra cost to you. Calculations remain independent and unaffected.",
    partners: [
      {
        id: "openrouter",
        name: "OpenRouter Unified API",
        tagline: "Access 300+ LLMs through one API key",
        description:
          "Route requests across OpenAI, Anthropic, Gemini, and DeepSeek with automatic fallback and zero markup on base provider rates.",
        ctaLabel: "Explore Unified API",
        url: "https://openrouter.ai/?ref=tokenmeter",
        badge: "Multi-Model Routing",
      },
      {
        id: "runpod",
        name: "RunPod Cloud GPUs",
        tagline: "Dedicated H100 / A100 inference pods",
        description:
          "When monthly API spend crosses ~$400/mo, self-hosting open-weights models like Llama or Qwen on dedicated GPUs can cut unit cost.",
        ctaLabel: "Check GPU Hourly Rates",
        url: "https://www.runpod.io/?ref=tokenmeter",
        badge: "Self-Hosting Option",
      },
    ],
  },
};
