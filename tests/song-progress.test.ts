import { describe, expect, it } from "vitest";
import { formatSongProgress, songProgress } from "@/components/order/SongPreviewOffer";

describe("song recording progress", () => {
  it("is fast at first, near 90% at about two minutes", () => {
    expect(songProgress(0)).toBe(4);
    expect(songProgress(60_000)).toBeGreaterThan(65);
    expect(songProgress(120_000)).toBeGreaterThan(90);
    expect(songProgress(120_000)).toBeLessThan(91);
  });

  it("keeps moving after that and never reaches 100%", () => {
    let last = songProgress(115_000);
    for (let t = 120_000; t <= 30 * 60_000; t += 30_000) {
      const p = songProgress(t);
      expect(p).toBeGreaterThan(last);
      expect(p).toBeLessThan(100);
      last = p;
    }
  });

  it("shows whole numbers, then two decimals past 90%", () => {
    expect(formatSongProgress(42.7)).toBe("42%");
    expect(formatSongProgress(97.128)).toBe("97,12%");
    expect(formatSongProgress(99.99)).toBe("99,99%");
  });
});
