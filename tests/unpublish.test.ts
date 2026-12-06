import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const m = vi.hoisted(() => ({
  save: vi.fn(),
  yt: vi.fn(),
  graph: vi.fn(),
  rows: [] as Array<{ kind: string; state: string; video_id: string | null }>,
  deleted: [] as string[],
}));
vi.mock("@/lib/orders-store", () => ({ orderStore: { saveAsync: m.save } }));
vi.mock("@/services/youtube/youtube-service", () => ({ deleteYouTubeVideo: m.yt }));
vi.mock("@/services/facebook/facebook-service", () => ({ deleteGraphObject: m.graph }));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: async () => ({ data: m.rows, error: null }) }),
      delete: () => ({ eq: () => ({ eq: async (_k: string, kind: string) => { m.deleted.push(kind); return { error: null }; } }) }),
    }),
  }),
}));

import { unpublishOrder } from "@/workflows/production/unpublish";

const order = () => ({
  id: "o1", recipientName: "Ala", allowPublicDistribution: true,
  youtubeResult: { status: "uploaded", videoId: "yt1", url: "https://youtu.be/yt1" },
  youtubeShortResult: { status: "uploaded", videoId: "yt2" },
}) as unknown as OrderRecord;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.FACEBOOK_PAGE_ACCESS_TOKEN = "t";
  m.deleted = [];
  m.rows = [{ kind: "video", state: "submitted", video_id: "fb1" }, { kind: "reel", state: "pending", video_id: null }];
});

describe("unpublishOrder", () => {
  it("deletes everywhere, drops the queue and switches publishing off", async () => {
    m.yt.mockResolvedValue({ ok: true });
    m.graph.mockResolvedValue({ ok: true });
    const o = order();
    const r = await unpublishOrder(o);
    expect(m.yt.mock.calls.map((c) => c[0])).toEqual(["yt1", "yt2"]);
    expect(m.graph).toHaveBeenCalledWith("t", "fb1", "Facebook");
    expect(m.deleted).toEqual(["video", "reel"]);
    expect(r).toEqual({ removed: ["YouTube (film)", "YouTube (Short)", "Facebook (film)"], errors: [], keptKinds: [] });
    expect(o.allowPublicDistribution).toBe(false);
    expect(o.youtubeResult).toBeUndefined();
    expect(o.unpublishedAt).toBeTruthy();
  });

  it("keeps what failed so it can be tried again", async () => {
    m.yt.mockResolvedValueOnce({ ok: false, error: "quota" }).mockResolvedValueOnce({ ok: true });
    m.graph.mockResolvedValue({ ok: false, error: "denied" });
    const o = order();
    const r = await unpublishOrder(o);
    expect(r.errors).toEqual(["YouTube (film): quota", "Facebook (film): denied"]);
    expect(r.keptKinds).toEqual(["video"]);
    expect(o.youtubeResult?.videoId).toBe("yt1");
    expect(o.allowPublicDistribution).toBe(false);
    expect(o.unpublishedAt).toBeUndefined();
  });
});
