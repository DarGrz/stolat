import { describe, expect, it } from "vitest";
import { SERIES_MOTIFS, parseSeriesNames, parseSeriesTimes, planSeries, seriesFilmInput, warsawTime } from "@/lib/film-series";

describe("film series", () => {
  it("reads names one per line or with commas, capitalized and without repeats", () => {
    expect(parseSeriesNames("anna\nPiotr, kasia;\n\nanna\n x ")).toEqual(["Anna", "Piotr", "Kasia"]);
  });

  it("reads publication times", () => {
    expect(parseSeriesTimes("18, 9:00 13.30 25:00 9")).toEqual(["09:00", "13:30", "18:00"]);
  });

  it("converts Warsaw time to UTC in winter and in summer", () => {
    expect(warsawTime("2026-12-05", "09:00").toISOString()).toBe("2026-12-05T08:00:00.000Z");
    expect(warsawTime("2027-07-05", "09:00").toISOString()).toBe("2027-07-05T07:00:00.000Z");
  });

  it("gives every name the next time, skipping past and taken ones", () => {
    const now = new Date("2026-12-05T10:00:00Z"); // 11:00 in Warsaw
    const taken = new Set([warsawTime("2026-12-05", "13:00").toISOString()]);
    const plan = planSeries(["Anna", "Piotr", "Kasia"], ["09:00", "13:00", "18:00"], "2026-12-05", taken, now);
    expect(plan.map((p) => [p.name, p.at.toISOString()])).toEqual([
      ["Anna", "2026-12-05T17:00:00.000Z"],
      ["Piotr", "2026-12-06T08:00:00.000Z"],
      ["Kasia", "2026-12-06T12:00:00.000Z"],
    ]);
  });

  it("draws the mood and the gift per film, always published and without singers", () => {
    const input = seriesFilmInput({ id: "00000000-0000-0000-0000-000000000001", recipientName: "Anna", occasion: "urodziny" });
    expect(input.publish).toBe(true);
    expect(SERIES_MOTIFS).toContain(input.motif);
    expect(SERIES_MOTIFS).not.toContain("mezczyzna");
    const motifs = new Set(Array.from({ length: 40 }, (_, i) => seriesFilmInput({ id: `id-${i}`, recipientName: "Anna", occasion: "urodziny" }).motif));
    expect(motifs.size).toBeGreaterThan(3);
  });
});

describe("name-day films", () => {
  it("takes the two most common names of the day, both genders", async () => {
    const { namedayFilmNames } = await import("@/lib/film-series");
    expect(namedayFilmNames("12-04")).toContain("Barbara");
    expect(namedayFilmNames("12-24")).toEqual(["Ewa", "Adam"]);
    expect(namedayFilmNames("12-12")).toHaveLength(2);
  });
});

describe("series card styles in turn", () => {
  it("alternates the thumbnail look and the classic card", async () => {
    const { seriesFilmInput } = await import("@/lib/film-series");
    const item = { id: "00000000-0000-0000-0000-000000000002", recipientName: "Ewa", occasion: "imieniny" as const };
    expect([0, 1, 2, 3, 4].map((i) => seriesFilmInput(item, i).mood)).toEqual(["wesola", "uroczysta", "zabawna", "wzruszajaca", "wesola"]);
  });
});
