import { describe, expect, it } from "vitest";
import { formatSongProgress, recordingHeadline, RECORDING_HEADLINES, songProgress } from "@/components/order/SongPreviewOffer";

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

  it("always shows two decimals", () => {
    expect(formatSongProgress(4)).toBe("4,00%");
    expect(formatSongProgress(42.719)).toBe("42,71%");
    expect(formatSongProgress(97.128)).toBe("97,12%");
    expect(formatSongProgress(99.99)).toBe("99,99%");
  });

  it("changes the heading every 9 s and keeps the last one", () => {
    expect(recordingHeadline(0)).toBe("Nagrywamy Twoją piosenkę…");
    expect(recordingHeadline(8_999)).toBe("Nagrywamy Twoją piosenkę…");
    expect(recordingHeadline(9_000)).toBe("Szukamy idealnej melodii…");
    expect(recordingHeadline(12 * 9_000)).toBe("Szlifujemy ostatnie dźwięki…");
    expect(recordingHeadline(10 * 60_000)).toBe("Szlifujemy ostatnie dźwięki…");
    expect(RECORDING_HEADLINES).toHaveLength(13);
  });
});
