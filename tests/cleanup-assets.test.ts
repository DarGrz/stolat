import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const removed: string[][] = [];
const saved: OrderRecord[] = [];
const orders: Record<string, Partial<OrderRecord>> = {};
const excluded: string[] = [];

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const q = {
        select: () => q, eq: () => q, lt: () => q, is: () => q, not: () => q,
        limit: async () => ({ data: Object.keys(orders).map((order_id) => ({ order_id })), error: null }),
      };
      return q;
    },
    storage: {
      from: (bucket: string) => ({
        list: async (prefix: string) => ({ data: [{ id: "1", name: `${bucket}-a` }, { id: null, name: "folder" }], error: null, prefix }),
        remove: async (paths: string[]) => { removed.push(paths); return { error: null }; },
      }),
    },
  }),
}));
vi.mock("@/lib/concert", async (real) => ({
  ...(await real<typeof import("@/lib/concert")>()),
  listConcertExcluded: async () => new Set(excluded),
}));
vi.mock("@/lib/orders-store", () => ({
  orderStore: {
    findByIdAsync: async (id: string) => ({ id, assets: { mp3: "audio/x" }, ...orders[id] }),
    saveAsync: async (o: OrderRecord) => { saved.push(o); },
  },
}));

const { cleanupExpiredOrderAssets } = await import("@/workflows/reconciliation/cleanup-expired-assets");
const now = new Date("2026-12-20T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();

describe("media cleanup after 10 days", () => {
  beforeEach(() => {
    removed.length = 0; saved.length = 0; excluded.length = 0;
    for (const k of Object.keys(orders)) delete orders[k];
  });

  it("deletes the files of delivered orders and clears their links", async () => {
    orders.a = { emailSentAt: daysAgo(11), allowPublicDistribution: true, youtubeResult: { status: "uploaded", videoId: "v" } as OrderRecord["youtubeResult"] };
    const s = await cleanupExpiredOrderAssets(now);
    expect(s).toMatchObject({ eligibleOrders: 1, deletedObjects: 2 });
    expect(removed).toEqual([["a/video-a"], ["a/audio-a"]]);
    expect(saved[0]).toMatchObject({ assets: {}, assetsPurgedAt: now.toISOString() });
  });

  it("keeps the 16:9 film of a public film for the concert, until it is taken off", async () => {
    orders.c = {
      emailSentAt: daysAgo(11), productionState: "published", paymentStatus: "paid", allowPublicDistribution: true,
      assets: { video16x9: "video/c/video-a", mp3: "audio/c/audio-a" },
      youtubeResult: { status: "uploaded", videoId: "v", privacyStatus: "public" } as OrderRecord["youtubeResult"],
    } as Partial<OrderRecord>;
    expect(await cleanupExpiredOrderAssets(now)).toMatchObject({ eligibleOrders: 1, deletedObjects: 1 });
    expect(removed).toEqual([["c/audio-a"]]);
    expect(saved[0].assets).toEqual({ video16x9: "video/c/video-a" });

    removed.length = 0; saved.length = 0;
    excluded.push("c");
    await cleanupExpiredOrderAssets(now);
    expect(removed).toContainEqual(["c/video-a"]);
    expect(saved.at(-1)?.assets).toEqual({});
  });

  it("keeps files while the YouTube upload is pending, up to 30 days", async () => {
    orders.b = { emailSentAt: daysAgo(12), allowPublicDistribution: true };
    expect((await cleanupExpiredOrderAssets(now)).eligibleOrders).toBe(0);
    orders.b = { emailSentAt: daysAgo(31), allowPublicDistribution: true };
    expect((await cleanupExpiredOrderAssets(now)).eligibleOrders).toBe(1);
  });
});
