import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ after: vi.fn(), fetch: vi.fn(), active: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), after: mocks.after }));
vi.mock("@/lib/orders-store", () => ({
  orderStore: { findByIdAsync: vi.fn().mockResolvedValue(null), listActiveProductionIds: mocks.active },
}));
vi.mock("@/workflows/production/facebook", () => ({ publishFacebookOrder: vi.fn() }));

import { kickStalledProductions, startProduction } from "@/workflows/production/pipeline";

const active = (orderId: string, state: string, minutesAgo: number) =>
  ({ orderId, state, updatedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetch.mockResolvedValue({ ok: true, status: 202 });
  mocks.active.mockResolvedValue([]);
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("production start", () => {
  it("runs inside the current request instead of calling our own endpoint", async () => {
    startProduction("order-1");
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0][0](); // nothing due for an unknown order
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("falls back to the HTTP trigger outside a request", () => {
    mocks.after.mockImplementationOnce(() => { throw new Error("outside request scope"); });
    startProduction("order-2");
    expect(String(mocks.fetch.mock.calls[0][0])).toContain("/api/production/advance");
  });

  it("re-triggers orders idle for over 2 minutes in a state where a step is due", async () => {
    mocks.active.mockResolvedValue([
      active("lost-handoff", "lyrics_ready", 4),
      active("never-started", "paid", 3),
      active("fresh", "lyrics_ready", 1),
      active("working", "audio_generating", 10),
      active("self", "video_review", 9),
    ]);
    const kicked = await kickStalledProductions("self");
    expect(kicked).toBe(2);
    const ids = mocks.fetch.mock.calls.map(([, init]) => JSON.parse(init.body).orderId);
    expect(ids.sort()).toEqual(["lost-handoff", "never-started"]);
  });
});
