import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  claim: vi.fn(),
  save: vi.fn(),
  upload: vi.fn(),
  fetch: vi.fn(),
  events: [] as string[],
}));

vi.mock("@/lib/orders-store", () => ({
  orderStore: { findByIdAsync: mocks.find, claimProductionState: mocks.claim, saveAsync: mocks.save },
}));
vi.mock("@/lib/storage", () => ({ downloadFromStorage: vi.fn().mockResolvedValue(Buffer.from("video")) }));
vi.mock("@/services/openai/openai-service", () => ({ getOpenAI: () => null }));
vi.mock("@/services/youtube/youtube-service", () => ({ uploadYouTubeVideo: mocks.upload }));

import { advanceProduction } from "@/workflows/production/pipeline";

const order: OrderRecord = {
  id: "order", tokenHash: "hash", occasionType: "custom", recipientName: "Anna",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "rendering",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  productionState: "video_review", assets: { video16x9: "full.mp4", short9x16: "short.mp4" },
  createdAt: "2026-01-01", updatedAt: "2026-01-01",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.events.length = 0;
  mocks.find.mockResolvedValue(structuredClone(order));
  mocks.claim.mockImplementation(async (claimed: OrderRecord, _from: string, to: OrderRecord["productionState"]) => {
    claimed.productionState = to;
    return true;
  });
  mocks.save.mockImplementation(async (saved: OrderRecord) => {
    mocks.events.push(`save:${saved.productionState}`);
  });
  mocks.fetch.mockImplementation(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { kind: string };
    mocks.events.push(`facebook:${body.kind}`);
    return { ok: true, status: 202 };
  });
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("FACEBOOK_PUBLISH_ENABLED", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Facebook follows YouTube", () => {
  it("triggers both formats only after the YouTube results are saved", async () => {
    mocks.upload.mockImplementation(async () => {
      mocks.events.push("youtube");
      return { status: "uploaded", videoId: "id" };
    });
    await advanceProduction(order.id);
    expect(mocks.events).toEqual([
      "save:youtube_uploading", "youtube", "youtube", "save:published", "facebook:video", "facebook:reel",
    ]);
  });

  it("does not trigger the reel when its YouTube Short failed", async () => {
    mocks.upload.mockResolvedValueOnce({ status: "uploaded", videoId: "full" })
      .mockResolvedValueOnce({ status: "failed", error: "Short failed" });
    await advanceProduction(order.id);
    expect(mocks.events).toContain("facebook:video");
    expect(mocks.events).not.toContain("facebook:reel");
  });

  it("does not trigger Facebook when the full YouTube upload failed", async () => {
    mocks.upload.mockResolvedValue({ status: "failed", error: "Upload failed" });
    await advanceProduction(order.id);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("retries a failed Short without uploading the full video again", async () => {
    mocks.find.mockResolvedValue({
      ...structuredClone(order),
      youtubeResult: { status: "uploaded", videoId: "full" },
      youtubeShortResult: { status: "failed" },
    });
    mocks.upload.mockResolvedValue({ status: "uploaded", videoId: "short" });
    await advanceProduction(order.id);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.events).toContain("facebook:reel");
  });
});
