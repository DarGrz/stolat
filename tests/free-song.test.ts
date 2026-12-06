import { describe, expect, it } from "vitest";
import { adminSongSchema } from "@/lib/validation/admin-order";
import { validateOpenAILyrics } from "@/services/openai/openai-service";
import { buildGraphicPrompt } from "@/workflows/production/profiles";
import { freeSongMeta } from "@/workflows/production/pipeline";
import { SONG_BAND, type OrderRecord } from "@/types/order";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();
const section = (tag: string) => `[${tag}]\nHej na hali owce idą\nHej na hali słonko świeci\nHej na hali wiatr zawieje\nHej na hali czas poleci`;
const lyrics = ["Chorus", "Verse 1", "Chorus", "Verse 2", "Chorus", "Bridge", "Chorus", "Final Chorus"].map(section).join("\n\n");

describe("free song (no wishes)", () => {
  it("lyrics need no name in the chorus", () => {
    expect(validateOpenAILyrics(lyrics, "", [], undefined, true, false)).toEqual([]);
    expect(validateOpenAILyrics(lyrics, "Marek", [])).toContain("Imię solenizanta (w poprawnej formie) musi pojawić się w refrenie.");
  });

  it("the card is a cover with the title and the band, without wishes or presents", () => {
    const prompt = buildGraphicPrompt(cfg, {
      dedication: { recipient: "Hej, na hali", cover: { title: "Hej, na hali", band: SONG_BAND } },
      seed: "x:horizontal:1",
      customScene: "Tatra meadow",
    });
    expect(prompt).toContain('"Hej, na hali"');
    expect(prompt).toContain(`"${SONG_BAND}"`);
    expect(prompt).toMatch(/cover artwork/);
    expect(prompt).not.toContain(cfg.card.presents);
    for (const text of [...cfg.card.compositions, ...cfg.card.finishes, ...cfg.card.backgrounds]) expect(prompt).not.toContain(text);
    expect(prompt).not.toContain(cfg.card.wishes.default);
  });

  it("YouTube credits the band and adds the lyrics to the film", () => {
    const order = {
      freeSong: { title: "Hej, na hali", theme: "hala", voice: "female" },
      lyricsResult: { title: "Hej, na hali", lyrics },
      youtubeResult: { url: "https://youtu.be/abc" },
    } as unknown as OrderRecord;
    const film = freeSongMeta(order);
    expect(film.title).toBe(`Hej, na hali – ${SONG_BAND} 🎶`);
    expect(film.description).toContain("Hej na hali owce idą");
    expect(film.description).not.toContain("[Chorus]");
    const short = freeSongMeta(order, true);
    expect(short.title).toMatch(/#Shorts$/);
    expect(short.description).toContain("https://youtu.be/abc");
    expect(short.description).not.toContain("Tekst:");
  });

  it("the form needs a title, a theme and a music style", () => {
    expect(adminSongSchema.safeParse({ title: "Hej", theme: "o górach", prompts: {} }).success).toBe(false);
    const ok = adminSongSchema.safeParse({ title: "hej, na hali", theme: "o górach", performers: "gorale", prompts: { music: "góralska pieśń, kobiecy chór" } });
    expect(ok.success && ok.data.title).toBe("Hej, na hali");
  });
});
