import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const mocks = vi.hoisted(() => ({ after: vi.fn(), fetch: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<object>()), after: mocks.after }));
vi.mock("@/lib/orders-store", () => ({ orderStore: { findByIdAsync: vi.fn().mockResolvedValue(null) } }));
vi.mock("@/workflows/production/facebook", () => ({ publishFacebookOrder: vi.fn() }));

import { kickStalledStarts, startProduction } from "@/workflows/production/pipeline";

const order = (id: string, state: OrderRecord["productionState"], minutesAgo: number, payment: OrderRecord["paymentStatus"] = "paid") =>
  ({ id, paymentStatus: payment, productionState: state, updatedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() }) as OrderRecord;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetch.mockResolvedValue({ ok: true, status: 202 });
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

  it("restarts only paid orders that never started for over 2 minutes", async () => {
    const kicked = await kickStalledStarts([
      order("stalled", "paid", 5),
      order("queued", "queued", 3),
      order("fresh", "paid", 1),
      order("running", "lyrics_generating", 10),
      order("unpaid", "queued", 10, "pending"),
    ]);
    expect(kicked).toBe(2);
    const ids = mocks.fetch.mock.calls.map(([, init]) => JSON.parse(init.body).orderId);
    expect(ids.sort()).toEqual(["queued", "stalled"]);
  });
});
