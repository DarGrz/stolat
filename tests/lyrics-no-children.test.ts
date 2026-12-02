import { describe, expect, it } from "vitest";
import { childMentions, childrenAllowed, lyricsRequestData, validateOpenAILyrics } from "@/services/openai/openai-service";

describe("no children in lyrics", () => {
  it("finds words about children, grandchildren and babies", () => {
    expect(childMentions("Dzieci biegają, a wnuki śpiewają")).toEqual(["dzieci", "wnuki"]);
    expect(childMentions("Nasz maluch i dzieciaki")).toEqual(["maluch", "dzieciaki"]);
    expect(childMentions("Sto lat, Kasiu, niech się dzieje")).toEqual([]);
    expect(childMentions("Syn i córka składają życzenia")).toEqual([]);
  });

  it("rejects lyrics that mention children so they are written again", () => {
    const lyrics = "[Chorus]\nKasiu, sto lat\nDzieci śpiewają\nRaz\nDwa";
    expect(validateOpenAILyrics(lyrics, "Kasia", []).some((e) => e.includes("dzieciach"))).toBe(true);
    expect(validateOpenAILyrics(lyrics.replace("Dzieci", "Goście"), "Kasia", []).some((e) => e.includes("dzieciach"))).toBe(false);
  });

  it("tells the lyrics model to leave children out", () => {
    expect(lyricsRequestData({ recipientName: "Kasia", relation: "mama", perspective: "x" })).toContain("dzieci");
  });

  it("allows children when the customer wrote about them in the dedication or description", () => {
    expect(childrenAllowed({ dedication: "Od dzieci i wnuków" })).toBe(true);
    expect(childrenAllowed({ hobbies: "Kocha spędzać czas z wnukami" })).toBe(true);
    expect(childrenAllowed({ dedication: "Od Pawła", hobbies: "Lubi góry" })).toBe(false);
    expect(lyricsRequestData({ recipientName: "Ewa", relation: "babcia", perspective: "x", dedication: "Od wnuków" })).not.toContain("zakazane_tematy");
    const lyrics = "[Chorus]\nEwo, sto lat\nWnuki śpiewają\nRaz\nDwa";
    expect(validateOpenAILyrics(lyrics, "Ewa", [], undefined, true).some((e) => e.includes("dzieciach"))).toBe(false);
  });
});
