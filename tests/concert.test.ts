import { describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => null }));
vi.mock("@/lib/orders-store", () => ({ orderStore: {} }));
vi.mock("@/lib/storage", () => ({ signedStorageUrl: async () => null }));

const { concertLabel, isConcertEligible, pickConcertSong } = await import("@/lib/concert");

let n = 0;
function film(over: Partial<OrderRecord> = {}): OrderRecord {
  n++;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    createdAt: `2026-11-${String(n).padStart(2, "0")}T10:00:00Z`,
    recipientName: "Zosia",
    occasionType: "urodziny",
    productionState: "published",
    paymentStatus: "paid",
    allowPublicDistribution: true,
    assets: { video16x9: `video/${n}/full-16x9.mp4` },
    youtubeResult: { status: "uploaded", videoId: `yt${n}`, privacyStatus: "public" },
    ...over,
  } as OrderRecord;
}

describe("isConcertEligible", () => {
  it("takes finished public films with the customer's consent", () => {
    expect(isConcertEligible(film())).toBe(true);
    expect(isConcertEligible(film({ productionState: "email_failed" }))).toBe(true);
    expect(isConcertEligible(film({ createdByAdmin: true, paymentStatus: undefined, allowPublicDistribution: false }))).toBe(true);
  });

  it("skips films without consent, file, public YouTube video or that are held", () => {
    expect(isConcertEligible(film({ allowPublicDistribution: false }))).toBe(false);
    expect(isConcertEligible(film({ paymentStatus: "pending" } as Partial<OrderRecord>))).toBe(false);
    expect(isConcertEligible(film({ assets: {} }))).toBe(false);
    expect(isConcertEligible(film({ productionState: "video_rendering" }))).toBe(false);
    expect(isConcertEligible(film({ youtubeResult: { status: "uploaded", videoId: "x", privacyStatus: "unlisted" } } as Partial<OrderRecord>))).toBe(false);
    expect(isConcertEligible(film({ youtubeResult: { status: "failed" } } as Partial<OrderRecord>))).toBe(false);
    expect(isConcertEligible(film({ publishHold: "2026-12-01T10:00:00Z" }))).toBe(false);
  });
});

describe("pickConcertSong", () => {
  it("plays paid concert songs first, the oldest delivered first", () => {
    const old = film({ createdByAdmin: true });
    const unpaid = film({ emailSentAt: "2026-11-30T10:00:00Z" });
    const later = film({ concert: true, emailSentAt: "2026-12-02T10:00:00Z" });
    const earlier = film({ concert: true, emailSentAt: "2026-12-01T10:00:00Z" });
    const pick = pickConcertSong([old, unpaid, later, earlier], [], new Set());
    expect(pick).toEqual({ order: earlier, source: "queue" });
    expect(pickConcertSong([old, unpaid, later, earlier], [{ orderId: earlier.id }], new Set())?.order).toBe(later);
  });

  it("films without the concert extra only fill in at random", () => {
    const a = film();
    expect(pickConcertSong([a], [], new Set(), () => 0)).toEqual({ order: a, source: "random" });
  });

  it("with an empty queue plays a random film not among the recent plays", () => {
    const pool = Array.from({ length: 10 }, () => film());
    const plays = pool.slice(0, 5).map((o) => ({ orderId: o.id })); // newest first, half the pool is recent
    const allPlayed = [...plays, ...pool.slice(5).map((o) => ({ orderId: o.id }))];
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const pick = pickConcertSong(pool, allPlayed, new Set(), () => r);
      expect(pick?.source).toBe("random");
      expect(pool.slice(0, 5)).not.toContain(pick?.order);
    }
  });

  it("never plays excluded films", () => {
    const a = film();
    const b = film();
    expect(pickConcertSong([a, b], [], new Set([a.id]))?.order).toBe(b);
    expect(pickConcertSong([a], [{ orderId: a.id }], new Set([a.id]))).toBeNull();
    expect(pickConcertSong([], [], new Set())).toBeNull();
  });

  it("repeats a film when it is the only one", () => {
    const a = film({ createdByAdmin: true });
    expect(pickConcertSong([a], [{ orderId: a.id }], new Set())).toEqual({ order: a, source: "random" });
  });
});

describe("concertLabel", () => {
  it("uses the card lines when there are any", () => {
    const o = film({ cardLines: { recipient: "dla Zosi", occasion: "z okazji 30. urodzin", sender: "od koleżanek z pracy" }, lyricsResult: { title: "Sto lat, Zosiu" } } as Partial<OrderRecord>);
    expect(concertLabel(o)).toEqual({ recipient: "Dla Zosi", details: "z okazji 30. urodzin · od koleżanek z pracy", title: "Sto lat, Zosiu" });
  });

  it("falls back to the name forms and the occasion", () => {
    const o = film({ nameForms: { genitive: "Marka" }, occasionType: "imieniny" } as Partial<OrderRecord>);
    expect(concertLabel(o)).toEqual({ recipient: "Dla Marka", details: "z okazji imienin", title: "" });
  });
});
