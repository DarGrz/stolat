import { beforeEach, describe, expect, it, vi } from "vitest";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { eligibleForFacebook } from "@/lib/facebook-publication";
import type { OrderRecord } from "@/types/order";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  signed: vi.fn(),
  config: vi.fn(),
  video: vi.fn(),
  reel: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));
vi.mock("@/lib/storage", () => ({ signedStorageUrl: mocks.signed }));
vi.mock("@/services/facebook/facebook-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/facebook/facebook-service")>()),
  facebookConfig: mocks.config,
  publishFacebookVideo: mocks.video,
  publishFacebookReel: mocks.reel,
}));

import { FacebookPublishError } from "@/services/facebook/facebook-service";
import { publishFacebookOrder, retryFacebookPublication, type FacebookState } from "@/workflows/production/facebook";

const order: OrderRecord = {
  id: "order", tokenHash: "hash", occasionType: "custom", recipientName: "Anna",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "rendering",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  facebookConsentVersion: FACEBOOK_CONSENT_VERSION, productionState: "published",
  youtubeResult: { status: "uploaded", videoId: "full" },
  youtubeShortResult: { status: "uploaded", videoId: "short" },
  assets: { video16x9: "video/full.mp4", short9x16: "video/short.mp4" },
  createdAt: "2026-01-01", updatedAt: "2026-01-01",
};

let state: FacebookState;
let lastError: string | null;
let videoId: string | null;
let currentOrder: OrderRecord;

beforeEach(() => {
  vi.clearAllMocks();
  state = "pending";
  lastError = null;
  videoId = null;
  currentOrder = { ...order };
  mocks.config.mockReturnValue({ pageId: "123", accessToken: "test" });
  mocks.signed.mockResolvedValue("https://example.com/signed");
  mocks.video.mockResolvedValue("456");
  mocks.from.mockImplementation((table: string) => {
    if (table === "orders" || table === "productions") {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() {
          return {
            data: table === "orders" ? {
              payment_status: currentOrder.paymentStatus,
              allow_public_distribution: currentOrder.allowPublicDistribution,
              facebook_consent_version: currentOrder.facebookConsentVersion,
              recipient_name: currentOrder.recipientName,
            } : {
              state: currentOrder.productionState,
              parameters_json: { assets: currentOrder.assets, youtubeResult: currentOrder.youtubeResult, youtubeShortResult: currentOrder.youtubeShortResult },
            },
            error: null,
          };
        },
      };
    }
    return {
    update(values: { state?: FacebookState; last_error?: string | null; video_id?: string | null }) {
      const filters: Record<string, string> = {};
      const query = {
        eq(key: string, value: string) { filters[key] = value; return query; },
        in(key: string, values: string[]) { filters[key] = values.includes(state) ? state : ""; return query; },
        select() { return query; },
        async maybeSingle() {
          if (filters.state !== state) return { data: null, error: null };
          if (values.state) state = values.state;
          if (values.last_error !== undefined) lastError = values.last_error;
          if (values.video_id !== undefined) videoId = values.video_id;
          return { data: { order_id: order.id }, error: null };
        },
      };
      return query;
    },
    };
  });
});

describe("Facebook order publication", () => {
  it("excludes old orders, unpaid orders and missing assets", () => {
    expect(eligibleForFacebook({ ...order, facebookConsentVersion: undefined }, "video")).toBe(false);
    expect(eligibleForFacebook({ ...order, facebookConsentVersion: "older" }, "video")).toBe(false);
    expect(eligibleForFacebook({ ...order, paymentStatus: "pending" }, "video")).toBe(false);
    expect(eligibleForFacebook({ ...order, assets: {} }, "reel")).toBe(false);
  });

  it("publishes a song of the day only as a vertical Reel, not as the horizontal film", () => {
    const daily = { ...order, freeSong: { daily: true } } as unknown as typeof order;
    expect(eligibleForFacebook(daily, "video")).toBe(false);
    expect(eligibleForFacebook(daily, "reel")).toBe(eligibleForFacebook(order, "reel"));
    expect(eligibleForFacebook(order, "video")).toBe(true);
  });

  it("waits for the corresponding YouTube upload before publishing each format", async () => {
    currentOrder.youtubeResult = { status: "failed" };
    currentOrder.youtubeShortResult = { status: "failed" };
    await publishFacebookOrder(order.id, "video");
    await publishFacebookOrder(order.id, "reel");
    expect(mocks.video).not.toHaveBeenCalled();
    expect(mocks.reel).not.toHaveBeenCalled();
    expect(eligibleForFacebook({ ...order, productionState: "youtube_uploading" }, "video")).toBe(false);
    expect(eligibleForFacebook({ ...order, youtubeShortResult: { status: "failed" } }, "video")).toBe(true);
    expect(eligibleForFacebook({ ...order, youtubeShortResult: { status: "failed" } }, "reel")).toBe(false);
    expect(eligibleForFacebook({ ...order, youtubeResult: { status: "uploaded" } }, "video")).toBe(false);
    expect(eligibleForFacebook({ ...order, youtubeResult: { status: "failed" } }, "reel")).toBe(false);
  });

  it("claims a publication once even when two workers run concurrently", async () => {
    await Promise.all([publishFacebookOrder(order.id, "video"), publishFacebookOrder(order.id, "video")]);
    expect(mocks.video).toHaveBeenCalledTimes(1);
    expect(state).toBe("submitted");
    expect(videoId).toBe("456");
  });

  it("does not claim or publish an order without the new consent", async () => {
    currentOrder.facebookConsentVersion = undefined;
    await publishFacebookOrder(order.id, "video");
    expect(state).toBe("pending");
    expect(mocks.video).not.toHaveBeenCalled();
  });

  it("does not automatically repeat an ambiguous upload", async () => {
    mocks.video.mockRejectedValue(new FacebookPublishError("Nieznany wynik", true));
    await publishFacebookOrder(order.id, "video");
    expect(state).toBe("needs_review");
    expect(lastError).toBe("Nieznany wynik");
    await publishFacebookOrder(order.id, "video");
    expect(mocks.video).toHaveBeenCalledTimes(1);
    expect(await retryFacebookPublication(order.id, "video")).toBe(false);
    expect(state).toBe("needs_review");
  });

  it("allows an administrator to requeue a definite failure", async () => {
    state = "failed";
    lastError = "Błąd";
    expect(await retryFacebookPublication(order.id, "video")).toBe(true);
    expect(state).toBe("pending");
    expect(lastError).toBeNull();
  });

  it("can re-trigger a pending publication without resetting an upload", async () => {
    expect(await retryFacebookPublication(order.id, "video")).toBe(true);
    state = "uploading";
    expect(await retryFacebookPublication(order.id, "video")).toBe(false);
  });
});
