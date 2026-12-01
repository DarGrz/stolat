import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const usage = { provider: "openai", model: "test", inputTokens: 0, outputTokens: 0, usd: 0 };
const mocks = vi.hoisted(() => ({
  find: vi.fn(), claim: vi.fn(), save: vi.fn(),
  generate: vi.fn(), verify: vi.fn(), animate: vi.fn(), upload: vi.fn(),
}));

vi.mock("@/lib/orders-store", () => ({
  orderStore: { findByIdAsync: mocks.find, claimProductionState: mocks.claim, saveAsync: mocks.save },
}));
vi.mock("@/lib/storage", () => ({
  uploadToStorage: mocks.upload,
  downloadFromStorage: vi.fn().mockResolvedValue(Buffer.from("img")),
  signedStorageUrl: vi.fn(),
}));
vi.mock("@/services/visuals/visual-service", () => ({
  generateGraphic: mocks.generate,
  verifyGraphicText: mocks.verify,
  animateGraphic: mocks.animate,
  toThumbnailJpeg: vi.fn().mockResolvedValue(Buffer.from("jpg")),
}));
vi.mock("@/workflows/production/facebook", () => ({ publishFacebookOrder: vi.fn() }));
// Only the 16:9 card in these tests: the configuration switches the Shorts off.
vi.mock("@/lib/ai-config/store", async () => {
  const { seedAiConfig } = await import("./helpers/ai-config");
  const cfg = seedAiConfig();
  cfg.production.shortsEnabled = false;
  return { aiConfigForOrder: async () => cfg };
});

import { advanceProduction } from "@/workflows/production/pipeline";

const base: OrderRecord = {
  id: "order", tokenHash: "hash", occasionType: "urodziny", recipientName: "Kasia",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "rendering",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  productionState: "lyrics_ready", performance: { kind: "duet", lead: "male" },
  createdAt: "2026-01-01", updatedAt: new Date().toISOString(),
};
let saved: OrderRecord;

beforeEach(() => {
  vi.clearAllMocks();
  saved = structuredClone(base);
  mocks.find.mockImplementation(async () => structuredClone(saved));
  mocks.claim.mockImplementation(async (o: OrderRecord, _from: string, to: OrderRecord["productionState"]) => {
    o.productionState = to;
    return true;
  });
  mocks.save.mockImplementation(async (o: OrderRecord) => { saved = structuredClone(o); });
  mocks.upload.mockImplementation(async (p: string) => p);
  let n = 0;
  mocks.generate.mockImplementation(async (_cfg: unknown, prompt: string) => ({ image: Buffer.from(`card-${++n}:${prompt.includes("Show the following performers") ? "people" : "plain"}`), usage }));
  mocks.animate.mockResolvedValue({ video: Buffer.from("mp4"), jobId: "job", model: "m", seconds: 8, usd: 0 });
});

const prompts = () => mocks.generate.mock.calls.map(([, prompt]) => String(prompt));
const verifiedLineups = () => mocks.verify.mock.calls.map(([, , , performance]) => performance?.kind ?? "none");

describe("graphic retries", () => {
  it("keeps the performers when a card passes the text check", async () => {
    mocks.verify.mockResolvedValueOnce({ ok: false, usage }).mockResolvedValueOnce({ ok: true, usage });
    await advanceProduction("order");
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    expect(verifiedLineups()).toEqual(["duet", "duet"]);
    expect(mocks.verify.mock.calls[0][2]).toMatchObject({ recipient: "Kasia", occasion: "urodziny" });
    expect(saved.assets?.withoutPerformers16x9).toBe(false);
    expect(mocks.animate.mock.calls[0][2]).toContain("performers already visible");
  });

  it("drops the performers after 3 failed checks and makes a plain card", async () => {
    mocks.verify
      .mockResolvedValueOnce({ ok: false, usage }).mockResolvedValueOnce({ ok: false, usage })
      .mockResolvedValueOnce({ ok: false, usage }).mockResolvedValueOnce({ ok: true, usage });
    await advanceProduction("order");
    expect(mocks.generate).toHaveBeenCalledTimes(4);
    expect(verifiedLineups()).toEqual(["duet", "duet", "duet", "none"]);
    expect(prompts()[3]).toContain("No people");
    expect(saved.assets?.withoutPerformers16x9).toBe(true);
    expect(saved.graphicRejections?.map((r) => [r.performers, r.attempt])).toEqual([[true, 1], [true, 2], [true, 3]]);
    // The clip is animated without performers too.
    expect(mocks.animate.mock.calls[0][2]).toContain("No people");
    expect(mocks.animate.mock.calls[0][2]).not.toContain("performers already visible");
  });

  it("uses the last plain card as generated when every check fails — no lettering added", async () => {
    mocks.verify.mockResolvedValue({ ok: false, usage });
    await advanceProduction("order");
    expect(mocks.generate).toHaveBeenCalledTimes(6);
    expect(prompts().every((p) => !p.includes("No text or numbers"))).toBe(true);
    const graphicUpload = mocks.upload.mock.calls.find(([p]) => String(p).endsWith("graphic.png"));
    expect(String(graphicUpload?.[1])).toBe("card-6:plain");
    expect(saved.productionState).toBe("audio_review");
  });

  it("gives an order without performers 3 attempts and then uses the last card", async () => {
    saved = { ...structuredClone(base), performance: undefined };
    mocks.verify.mockResolvedValue({ ok: false, usage });
    await advanceProduction("order");
    expect(mocks.generate).toHaveBeenCalledTimes(3);
    expect(saved.assets?.withoutPerformers16x9).toBe(false);
  });
});
