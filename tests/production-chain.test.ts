import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const mocks = vi.hoisted(() => ({
  find: vi.fn(), claim: vi.fn(), save: vi.fn(), upload: vi.fn(), retryIds: vi.fn(), state: { current: "" }, stored: { order: null as unknown },
}));

vi.mock("@/lib/orders-store", () => ({
  orderStore: {
    findByIdAsync: mocks.find, claimProductionState: mocks.claim, saveAsync: mocks.save,
    listYouTubeRetryIds: mocks.retryIds,
  },
}));
vi.mock("@/lib/storage", () => ({ downloadFromStorage: vi.fn().mockResolvedValue(Buffer.from("video")) }));
vi.mock("@/services/openai/openai-service", () => ({ getOpenAI: () => null }));
vi.mock("@/services/youtube/youtube-service", () => ({ uploadYouTubeVideo: mocks.upload }));
vi.mock("@/workflows/production/facebook", () => ({ publishFacebookOrder: vi.fn() }));

import { runProductionSteps } from "@/workflows/production/pipeline";

const base: OrderRecord = {
  id: "order", tokenHash: "hash", occasionType: "custom", recipientName: "Anna",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "rendering",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  productionState: "video_review", assets: { video16x9: "full.mp4" },
  createdAt: "2026-01-01", updatedAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.current = "video_review";
  mocks.retryIds.mockResolvedValue([]);
  mocks.stored.order = structuredClone(base);
  mocks.find.mockImplementation(async () => ({
    ...structuredClone(mocks.stored.order as OrderRecord), productionState: mocks.state.current,
  }));
  mocks.claim.mockImplementation(async (o: OrderRecord, from: string, to: OrderRecord["productionState"]) => {
    if (mocks.state.current !== from) return false;
    o.productionState = to;
    mocks.state.current = to as string;
    return true;
  });
  mocks.save.mockImplementation(async (o: OrderRecord) => {
    mocks.state.current = o.productionState as string;
    mocks.stored.order = structuredClone(o);
  });
  mocks.upload.mockResolvedValue({ status: "uploaded", videoId: "id" });
});

describe("runProductionSteps", () => {
  it("returns idle when nothing is due", async () => {
    mocks.state.current = "completed";
    await expect(runProductionSteps("order", Date.now() + 285_000)).resolves.toBe("idle");
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("hands off instead of starting a step that would not fit before the deadline", async () => {
    await expect(runProductionSteps("order", Date.now() + 5_000)).resolves.toBe("out_of_time");
    expect(mocks.state.current).toBe("published");
  });

  it("runs the next step in the same invocation when it fits", async () => {
    let claims = 0;
    mocks.claim.mockImplementation(async (o: OrderRecord, from: string, to: OrderRecord["productionState"]) => {
      claims++;
      if (mocks.state.current !== from) return false;
      o.productionState = to;
      mocks.state.current = to as string;
      return true;
    });
    // published → email fails without a token and gives up after MAX_ATTEMPTS;
    // the point is that it ran here instead of in a new invocation.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(runProductionSteps("order", Date.now() + 285_000)).resolves.toBe("idle");
      expect(claims).toBeGreaterThanOrEqual(2);
      expect(mocks.state.current).toBe("failed");
    } finally {
      log.mockRestore();
    }
  });
});
