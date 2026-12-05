import { describe, expect, it } from "vitest";
import { dayLabel, knowQuestion, MAIN_DAYS, namedayPicks, warsawDayKey } from "@/lib/namedays";
import { namedayCaption, plannedCards, slotMinutes, warsawNow } from "@/lib/nameday-posts";
import { easter, holidayMood, seasonMood, weatherMood } from "@/lib/nameday-posts/background";
import { cardTextSvg } from "@/lib/nameday-posts/card";
import { CHRISTMAS_MOTIFS, YEAR_MOTIFS, motifPrompt, pickMotifs } from "@/lib/nameday-posts/motifs";

describe("name-day picks", () => {
  it("picks popular names of the day, at most two per gender", () => {
    const dec4 = namedayPicks("12-04");
    expect(dec4.female.map((n) => n.name)).toContain("Barbara");
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) {
      const p = namedayPicks(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
      expect(p.male.length).toBeLessThanOrEqual(2);
      expect(p.female.length).toBeLessThanOrEqual(2);
    }
  });

  it("shows popular names on their main day and otherwise rarely", () => {
    expect(namedayPicks("06-24").male.map((n) => n.name)).toContain("Jan");
    expect(namedayPicks("03-19").male.map((n) => n.name)).toContain("Józef");
    expect(MAIN_DAYS.Jan).toEqual(["06-24"]);
    let previous = -Infinity;
    let day = 0;
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++, day++) {
      const key = `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (key === "06-24" || !namedayPicks(key).male.some((n) => n.name === "Jan")) continue;
      expect(day - previous).toBeGreaterThanOrEqual(30);
      previous = day;
    }
  });

  it("asks in the accusative", () => {
    expect(knowQuestion("Barbara", "female")).toBe("Znasz jakąś Barbarę?");
    expect(knowQuestion("Krzysztof", "male")).toBe("Znasz jakiegoś Krzysztofa?");
    expect(knowQuestion("Antoni", "male")).toBe("Znasz jakiegoś Antoniego?");
    expect(knowQuestion("Kuba", "male")).toBe("Znasz jakiegoś Kubę?");
    expect(knowQuestion("Beatrycze", "female")).toBe("Znasz jakąś Beatrycze?");
  });

  it("formats the day", () => {
    expect(dayLabel("12-04")).toBe("4 grudnia");
    expect(warsawDayKey(new Date("2026-12-31T23:30:00Z"))).toBe("01-01");
  });
});

describe("name-day posts", () => {
  it("puts men at 6:00 and 7:00 and women at 8:00 and 9:00", () => {
    const cards = plannedCards("2026-12-24");
    expect(cards.filter((c) => c.gender === "male").map((c) => c.slot)).toEqual(["06:00", "07:00"]);
    expect(cards.filter((c) => c.gender === "female").map((c) => c.slot)).toEqual(["08:00", "09:00"]);
    expect(slotMinutes("08:00")).toBe(480);
  });

  it("knows the Warsaw date and time", () => {
    expect(warsawNow(new Date("2026-12-04T05:30:00Z"))).toEqual({ date: "2026-12-04", hour: 6, minutes: 390 });
    expect(warsawNow(new Date("2026-07-01T22:10:00Z")).date).toBe("2026-07-02");
  });

  it("writes the post text with the link", () => {
    const text = namedayCaption("Łucja", "female");
    expect(text).toContain("Dziś imieniny obchodzi Łucja");
    expect(text).toContain("dla niej");
    expect(text).toContain("utm_campaign=lucja");
    expect(text).toContain("#lucja");
  });

  it("sets the mood from season, holidays and weather", () => {
    expect(easter(2027)).toBe("03-28");
    expect(holidayMood("12-24", 2026)).toMatch(/Christmas/);
    expect(holidayMood("03-29", 2027)).toMatch(/Easter/);
    expect(holidayMood("10-10", 2026)).toBeNull();
    expect(seasonMood("12-04")).toMatch(/Winter/);
    expect(seasonMood("07-04")).toMatch(/Summer/);
    expect(weatherMood({ code: 73, tempMax: -2, snowCm: 3, rainMm: 0 })).toMatch(/snow/);
    expect(weatherMood({ code: 51, tempMax: 2, snowCm: 0, rainMm: 0.2 })).toMatch(/rainy/);
    expect(weatherMood(null)).toBe("");
  });

  it("draws the card text", () => {
    const svg = cardTextSvg("Krzysztof", "male", "12-04");
    expect(svg).toContain("Znasz jakiegoś Krzysztofa?");
    expect(svg).toContain("DZIŚ IMIENINY · 4 GRUDNIA");
    expect(svg).toContain("dla niego");
    expect(svg).toContain("stolatci.pl");
    expect(svg).not.toMatch(/zł|\d+,\d\d/);
  });

  it("draws light text and a gold button on a dark picture", () => {
    const light = cardTextSvg("Ewa", "female", "12-24");
    const dark = cardTextSvg("Ewa", "female", "12-24", true);
    expect(light).toContain("#6a0d25");
    expect(dark).not.toContain("#6a0d25");
    expect(dark).toContain("#fffaf2");
    expect(dark).toContain("#f8dc9a");
  });

  it("draws different templates for the day, Christmas ones in December", () => {
    const xmas = pickMotifs("12-06", 2);
    expect(xmas).toHaveLength(2);
    expect(xmas[0].id).not.toBe(xmas[1].id);
    expect(xmas.every((m) => CHRISTMAS_MOTIFS.includes(m))).toBe(true);
    expect(pickMotifs("12-27", 2).every((m) => YEAR_MOTIFS.includes(m))).toBe(true);
    expect(pickMotifs("07-15", 2).every((m) => YEAR_MOTIFS.includes(m))).toBe(true);
    expect(new Set(CHRISTMAS_MOTIFS.map((m) => m.id)).size).toBe(CHRISTMAS_MOTIFS.length);
    const prompt = motifPrompt(CHRISTMAS_MOTIFS[0], "Winter.");
    expect(prompt).toContain("NO text");
    expect(prompt).toContain("Winter.");
  });
});
