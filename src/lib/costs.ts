import type { OrderRecord } from "@/types/order";

/**
 * Unit prices in USD (official price lists as of 2026-11). Override with env vars when
 * providers change prices — no code change needed.
 */
const num = (key: string, fallback: number) => {
  const v = Number(process.env[key]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

export const PRICES = {
  /** OpenAI text model, per 1M tokens. */
  openaiTextInput: () => num("PRICE_OPENAI_TEXT_INPUT_PER_M", 2.0),
  openaiTextOutput: () => num("PRICE_OPENAI_TEXT_OUTPUT_PER_M", 10.0),
  /** OpenAI GPT Image, per 1M tokens. */
  openaiImageInput: () => num("PRICE_OPENAI_IMAGE_INPUT_PER_M", 8.0),
  openaiImageOutput: () => num("PRICE_OPENAI_IMAGE_OUTPUT_PER_M", 30.0),
  openaiImageTextInput: () => num("PRICE_OPENAI_IMAGE_TEXT_INPUT_PER_M", 5.0),
  /** Fallback when the Images API response carries no usage. */
  openaiImageFlat: () => num("PRICE_OPENAI_IMAGE_FLAT", 0.2),
  /**
   * Gemini Omni Flash video, per second of output. Google's bill came to about $0.11 per
   * second of clip (30.11–2.12.2026); rounded up so the panel never shows less than we pay.
   */
  videoPerSecond: () => num("PRICE_VIDEO_PER_SECOND", 0.12),
  /** Kie.ai / Suno — credits per song and USD per credit. */
  kieCreditsPerSong: () => num("PRICE_KIE_CREDITS_PER_SONG", 12),
  kieUsdPerCredit: () => num("PRICE_KIE_USD_PER_CREDIT", 0.005),
  /** sunoapi.org (first backup, Kie's API) — 12.5 credits per song (two variants), $5 for 1000 credits. */
  sunoApiCreditsPerSong: () => num("PRICE_SUNOAPI_CREDITS_PER_SONG", 12.5),
  sunoApiUsdPerCredit: () => num("PRICE_SUNOAPI_USD_PER_CREDIT", 0.005),
  /** MusicAPI.ai (backup for Kie) — 20 credits per task (two variants); 1200 credits for $19. */
  musicApiCreditsPerSong: () => num("PRICE_MUSICAPI_CREDITS_PER_SONG", 20),
  musicApiUsdPerCredit: () => num("PRICE_MUSICAPI_USD_PER_CREDIT", 19 / 1200),
  /** Gemini fallbacks (image generation / text). */
  geminiImageFlat: () => num("PRICE_GEMINI_IMAGE_FLAT", 0.04),
  geminiTextFlat: () => num("PRICE_GEMINI_TEXT_FLAT", 0.002),
};

export type CostItem = NonNullable<OrderRecord["costs"]>["items"][number];

export function addCost(order: OrderRecord, item: Omit<CostItem, "at">): void {
  const costs = order.costs ?? { items: [], totalUsd: 0 };
  costs.items.push({ ...item, usd: Math.round(item.usd * 10000) / 10000, at: new Date().toISOString() });
  costs.totalUsd = Math.round(costs.items.reduce((sum, i) => sum + i.usd, 0) * 10000) / 10000;
  order.costs = costs;
}

export function textTokensUsd(inputTokens: number, outputTokens: number): number {
  return (inputTokens * PRICES.openaiTextInput() + outputTokens * PRICES.openaiTextOutput()) / 1_000_000;
}
