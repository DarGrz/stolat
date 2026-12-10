import { describe, expect, it } from "vitest";
import { defaultSettings, parseTopics, slotDate, slotsToStart, takeTopic, unusedTopics, type DailySongsSettings } from "@/lib/daily-songs";
import { wrapTitle } from "@/lib/daily-songs/card";
import { dailySongCaption } from "@/lib/facebook-publication";
import { validateOpenAILyrics, DAILY_SONG_SECTIONS } from "@/services/openai/openai-service";

const settings = (titles: string[], used: number[] = []): DailySongsSettings => ({
  ...defaultSettings(),
  topics: titles.map((title, i) => ({ id: `t${i}`, title, description: "", used: used[i] ?? 0 })),
});

describe("topics", () => {
  it("takes the least used topic in the list's order, then starts again from the top", () => {
    let s = settings(["A", "B"]);
    const picked: string[] = [];
    for (let i = 0; i < 5; i++) {
      const t = takeTopic(s)!;
      picked.push(t.topic.title);
      s = t.settings;
    }
    expect(picked).toEqual(["A", "B", "A", "B", "A"]);
    expect(unusedTopics(s)).toBe(0);
  });

  it("a topic added later goes next", () => {
    const s = settings(["A", "B", "C"], [1, 1, 0]);
    expect(takeTopic(s)!.topic.title).toBe("C");
    expect(takeTopic(settings([]))).toBeNull();
  });

  it("parses the panel's list and keeps the id and count of a topic already there", () => {
    const old = settings(["Dobrze, że jesteś"], [2]).topics;
    const topics = parseTopics("1. Dobrze, że jesteś | Akceptacja.\nNie jesteś sam\tBliskość.\n\nNowy temat\nnowy temat", old);
    expect(topics.map((t) => [t.title, t.description, t.used])).toEqual([
      ["Dobrze, że jesteś", "Akceptacja.", 2],
      ["Nie jesteś sam", "Bliskość.", 0],
      ["Nowy temat", "", 0],
    ]);
    expect(topics[0].id).toBe("t0");
  });

  it("has the 20 starting topics", () => {
    expect(defaultSettings().topics).toHaveLength(20);
  });
});

describe("schedule", () => {
  it("turns a Warsaw time into the right moment in winter and in summer", () => {
    expect(slotDate("2026-12-08", "07:30").toISOString()).toBe("2026-12-08T06:30:00.000Z");
    expect(slotDate("2026-07-08", "20:30").toISOString()).toBe("2026-07-08T18:30:00.000Z");
  });

  it("starts a slot two hours before its time and skips one the runner missed", () => {
    const slots = ["07:30", "12:30", "20:30"];
    expect(slotsToStart(null, slots, 5 * 60 + 29)).toEqual({ start: [], late: [] });
    expect(slotsToStart(null, slots, 5 * 60 + 30)).toEqual({ start: ["07:30"], late: [] });
    expect(slotsToStart({ date: "d", songs: [{ slot: "07:30", topicId: "", title: "", description: "", state: "producing" }] }, slots, 11 * 60))
      .toEqual({ start: ["12:30"], late: [] });
    expect(slotsToStart(null, slots, 9 * 60)).toEqual({ start: [], late: ["07:30"] });
  });
});

describe("texts", () => {
  it("TikTok points to the full song on YouTube, Facebook links it", () => {
    const song = { title: "Dobrze, że jesteś", tip: "Wyjdź dziś na chwilę na słońce.", fullUrl: "https://youtu.be/x" };
    expect(dailySongCaption("tiktok", song)).toBe("Dobrze, że jesteś 🎶\nWyjdź dziś na chwilę na słońce.\nCała piosenka na naszym YouTube – link w bio\n\n#dobrydzień #piosenka #motywacja #uśmiech #dlaciebie");
    expect(dailySongCaption("reel", song)).toContain("Cała piosenka: https://youtu.be/x");
    expect(dailySongCaption("instagram", song)).not.toContain("https://");
    expect(dailySongCaption("video", song)).toContain("💡 Rada na dziś: Wyjdź dziś na chwilę na słońce.");
  });

  it("wraps the heading into balanced lines", () => {
    expect(wrapTitle("Dobrze, że jesteś", 15)).toEqual(["Dobrze,", "że jesteś"]);
    expect(wrapTitle("Na miłość nigdy nie jest za późno", 24)).toEqual(["Na miłość nigdy", "nie jest za późno"]);
  });

  it("a full song: chorus, two verses, bridge, the chorus four times", () => {
    const four = "a\nb\nc\nd";
    const full = ["Chorus", "Verse 1", "Chorus", "Verse 2", "Chorus", "Bridge", "Chorus"].map((t) => `[${t}]\n${four}`).join("\n");
    expect(validateOpenAILyrics(full, "", [], undefined, true, false, DAILY_SONG_SECTIONS)).toEqual([]);
    const short = `[Chorus]\n${four}\n[Verse 1]\n${four}\n[Chorus]\n${four}`;
    expect(validateOpenAILyrics(short, "", [], undefined, true, false, DAILY_SONG_SECTIONS)).not.toEqual([]);
  });

  it("a saved style asking for a short song becomes a full-length one", async () => {
    const { fullLengthStyle } = await import("@/lib/daily-songs/runner");
    const fixed = fullLengthStyle("Melodic acoustic pop, catchy sing-along chorus, short song of about 30–40 seconds, intimate warm production.");
    expect(fixed).not.toMatch(/short song/);
    expect(fixed).toMatch(/full-length song of about 2 to 2.5 minutes/);
    expect(fullLengthStyle(fixed)).toBe(fixed);
  });
});

describe("colours", () => {
  it("follow the hour, the same for every picture of a song", async () => {
    const { backgroundPrompt, daypart } = await import("@/lib/daily-songs/card");
    expect([7, 12, 20, 1].map(daypart)).toEqual(["morning", "noon", "evening", "evening"]);
    const base = { title: "T", description: "d", orientation: "vertical" as const };
    const a = backgroundPrompt({ ...base, seed: "song:0", hour: 7, part: { index: 0, of: 3 } });
    const b = backgroundPrompt({ ...base, seed: "song:2", hour: 7, part: { index: 2, of: 3 } });
    const palette = (p: string) => p.match(/Colour palette: ([^.]+)\./)?.[1];
    expect(palette(a)).toBe(palette(b));
    expect(palette(a)).toBeTruthy();
  });
});
