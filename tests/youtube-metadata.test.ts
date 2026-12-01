import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const { getOpenAI, generateYouTubeMetaWithOpenAI } = vi.hoisted(() => ({
  getOpenAI: vi.fn(),
  generateYouTubeMetaWithOpenAI: vi.fn(),
}));
vi.mock("@/services/openai/openai-service", () => ({
  getOpenAI,
  generateYouTubeMetaWithOpenAI,
  generateLyricsWithOpenAI: vi.fn(),
}));

import { buildYouTubeMeta } from "@/workflows/production/pipeline";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

function order(occasionType: OrderRecord["occasionType"], customOccasion?: string): OrderRecord {
  return {
    id: "test",
    tokenHash: "test",
    occasionType,
    customOccasion,
    recipientName: "Kasia",
    musicStyle: "auto",
    mood: "wesola",
    email: "test@example.com",
    wantsInvoice: false,
    amountGrosze: 2900,
    currency: "PLN",
    paymentStatus: "paid",
    fulfillmentStatus: "rendering",
    invoiceStatus: "pending",
    allowPublicDistribution: true,
    termsVersion: "test",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  };
}

describe("YouTube song metadata", () => {
  beforeEach(() => {
    getOpenAI.mockReset().mockReturnValue(null);
    generateYouTubeMetaWithOpenAI.mockReset();
  });

  it("uses birthday wishes and recipient hashtags in the fallback", async () => {
    const meta = await buildYouTubeMeta(order("urodziny"), cfg);
    expect(meta.title).toContain("🎂 Sto lat!");
    expect(meta.title).toContain("Kasia");
    expect(meta.description).toContain("Dużo zdrowia");
    expect(meta.description).toContain("#Kasia #Urodziny");
    expect(meta.description).toContain("#StoLatCi");
    expect(meta.description).toContain("wygenerowane z pomocą AI");
  });

  it.each([
    ["imieniny", undefined, "imienin"],
    ["custom", "rocznica", "rocznica"],
    ["custom", undefined, "Wszystkiego najlepszego"],
  ] as const)("does not invent a birthday for %s", async (type, occasion, expected) => {
    const meta = await buildYouTubeMeta(order(type, occasion), cfg);
    expect(`${meta.title} ${meta.description}`).toContain(expected);
    expect(`${meta.title} ${meta.description} ${meta.tags.join(" ")}`.toLowerCase()).not.toContain("urodzin");
  });

  it("keeps up to ten valid AI-generated hashtags", async () => {
    getOpenAI.mockReturnValue({});
    generateYouTubeMetaWithOpenAI.mockResolvedValue({
      meta: {
        title: "🎂 Sto lat, Kasiu! ❤️ Piosenka dla Kasi 🎶",
        description: "Serdeczne życzenia!",
        tags: ["życzenia"],
        hashtags: ["#Kasia", "#Życzenia", "#niepoprawny!", ...Array.from({ length: 10 }, (_, i) => `#Tag${i}`)],
      },
      usage: { model: "test", inputTokens: 0, outputTokens: 0, usd: 0 },
    });
    const meta = await buildYouTubeMeta(order("urodziny"), cfg);
    const hashtags = meta.description.split("\n\n").at(-1)?.split(" ");
    expect(hashtags).toHaveLength(10);
    expect(hashtags).toContain("#Życzenia");
    expect(hashtags).not.toContain("#niepoprawny!");
    expect(generateYouTubeMetaWithOpenAI).toHaveBeenCalledWith(cfg, expect.objectContaining({ occasion: "Urodziny" }));
  });
});
