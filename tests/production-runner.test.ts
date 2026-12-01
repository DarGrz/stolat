import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/orders-store", () => ({ orderStore: {} }));
vi.mock("@/workflows/production/facebook", () => ({ publishFacebookOrder: vi.fn() }));

import { pickRunnable, type QueueEntry } from "@/workflows/production/runner";

const now = Date.parse("2026-12-01T12:00:00Z");
const entry = (orderId: string, state: string, minutesAgo = 0): QueueEntry =>
  ({ orderId, state, updatedAt: new Date(now - minutesAgo * 60_000).toISOString() });
const options = { concurrency: 3, musicPollMs: 15_000 };

describe("production runner queue", () => {
  it("starts due orders oldest first, up to the free slots", () => {
    const queue = [entry("a", "paid", 5), entry("b", "lyrics_ready", 4), entry("c", "video_review", 3), entry("d", "published", 2)];
    expect(pickRunnable(queue, new Set(["x"]), new Map(), options, now).map((e) => e.orderId)).toEqual(["a", "b"]);
  });

  it("skips orders running here and steps held elsewhere unless they are stale", () => {
    const queue = [entry("mine", "paid"), entry("busy", "video_rendering", 2), entry("crashed", "video_rendering", 11)];
    expect(pickRunnable(queue, new Set(["mine"]), new Map(), options, now).map((e) => e.orderId)).toEqual(["crashed"]);
  });

  it("asks for the music again only every musicPollMs", () => {
    const queue = [entry("waiting", "audio_review"), entry("checked", "audio_review")];
    const lastCheck = new Map([["checked", now - 5_000]]);
    expect(pickRunnable(queue, new Set(), lastCheck, options, now).map((e) => e.orderId)).toEqual(["waiting"]);
  });

  it("starts nothing when every slot is busy", () => {
    expect(pickRunnable([entry("a", "paid")], new Set(["x", "y", "z"]), new Map(), options, now)).toEqual([]);
  });
});
