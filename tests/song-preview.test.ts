import { describe, expect, it } from "vitest";
import { MAX_PER_IP, previewSkipReason } from "@/workflows/production/song-preview";

const now = Date.parse("2026-12-04T20:00:00Z");
const order = (over: Record<string, unknown> = {}) => ({
  id: "a", paymentStatus: "pending" as const, createdByAdmin: false,
  createdAt: "2026-12-04T19:55:00Z", visitor: { ip: "1.2.3.4", source: "facebook" }, ...over,
});

describe("song preview before payment", () => {
  it("is made for a fresh unpaid order", () => {
    expect(previewSkipReason(order(), [], now)).toBeNull();
  });
  it("is not made for paid, admin or day-old orders", () => {
    expect(previewSkipReason(order({ paymentStatus: "paid" }), [], now)).not.toBeNull();
    expect(previewSkipReason(order({ createdByAdmin: true }), [], now)).not.toBeNull();
    expect(previewSkipReason(order({ createdAt: "2026-12-03T19:00:00Z" }), [], now)).toBe("za stare");
  });
  it(`stops after ${MAX_PER_IP} songs from one IP address`, () => {
    const others = Array.from({ length: MAX_PER_IP }, (_, i) => ({ id: `o${i}`, visitor: { ip: "1.2.3.4", source: "facebook" }, musicJob: {} as never }));
    expect(previewSkipReason(order(), others, now)).toMatch(/limit/);
    expect(previewSkipReason(order({ visitor: { ip: "5.6.7.8", source: "facebook" } }), others, now)).toBeNull();
    expect(previewSkipReason(order(), others.slice(1), now)).toBeNull();
  });
  it("has no limit for our own addresses", () => {
    const others = Array.from({ length: MAX_PER_IP }, (_, i) => ({ id: `o${i}`, visitor: { ip: "1.2.3.4", source: "facebook" }, musicJob: {} as never }));
    process.env.PREVIEW_UNLIMITED_IPS = "9.9.9.9, 1.2.3.4";
    try {
      expect(previewSkipReason(order(), others, now)).toBeNull();
    } finally {
      delete process.env.PREVIEW_UNLIMITED_IPS;
    }
  });
  it("has no limit for orders from a local dev server", () => {
    const others = Array.from({ length: MAX_PER_IP }, (_, i) => ({ id: `o${i}`, visitor: { ip: "::1", source: "direct" }, musicJob: {} as never }));
    expect(previewSkipReason(order({ visitor: { ip: "::1", source: "direct" } }), others, now)).toBeNull();
  });
});
