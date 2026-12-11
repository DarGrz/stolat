import { describe, expect, it } from "vitest";
import { isChristmasSong } from "@/lib/christmas-song";
import { buildMusicStyle, RECIPIENT_PROFILES } from "@/workflows/production/profiles";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();
const santa = { kind: "solo", lead: "male", ensemble: "mikolaj" } as const;

describe("Christmas song", () => {
  it("is Christmas only for a Christmas occasion, not for a Christmas tree or Santa picked for another one", () => {
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Mikołajki", motif: { kind: "mikolaj" } })).toBe(true);
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Wigilia" })).toBe(true);
    expect(isChristmasSong({ occasionType: "custom", motif: { kind: "choinka" } })).toBe(false);
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Rocznica", motif: { kind: "choinka" } })).toBe(false);
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Dzień Babci", motif: { kind: "mikolaj" } })).toBe(false);
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Święta", motif: { kind: "tort" } })).toBe(true);
    expect(isChristmasSong({ occasionType: "custom", customOccasion: "Rocznica", motif: { kind: "tort" } })).toBe(false);
    expect(isChristmasSong({ occasionType: "urodziny", motif: { kind: "mikolaj" } })).toBe(false);
    expect(isChristmasSong({ occasionType: "imieniny", motif: { kind: "choinka" } })).toBe(false);
  });

  it("Santa sings in his own voice; the festive arrangement only for a Christmas song", () => {
    const xmas = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, santa, undefined, true);
    expect(xmas.style).toMatch(/Santa Claus himself/);
    expect(xmas.style).toMatch(/Christmas pop/);
    expect(xmas.style).not.toMatch(/birthday/i);
    const birthday = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, santa);
    expect(birthday.style).toMatch(/Santa Claus himself/);
    expect(birthday.style).not.toMatch(/Christmas pop|glockenspiel/);
  });
});
