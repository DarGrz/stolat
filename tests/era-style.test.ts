import { describe, expect, it } from "vitest";
import { buildMusicStyle, RECIPIENT_PROFILES } from "@/workflows/production/profiles";
import type { Performance } from "@/types/order";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

describe("era styles (Lata 60/80)", () => {
  it("the era's sound replaces the default pop and disco-polo genre", () => {
    const perf = { kind: "orchestra", lead: "male", ensemble: "lata80" } as Performance;
    const { style, exclude } = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, perf);
    expect(style).toContain("Stratocaster");
    expect(style).not.toContain(cfg.music.groove);
    expect(style).not.toContain(cfg.music.base);
    expect(style).not.toContain(cfg.music.orchestra);
    expect(exclude).toContain("violin");
    expect(exclude).not.toContain(cfg.music.excludeGenres);
  });

  it("the 60s beat too", () => {
    const perf = { kind: "orchestra", lead: "male", ensemble: "lata60" } as Performance;
    const { style } = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, perf);
    expect(style).toContain("spring reverb");
    expect(style).not.toContain(cfg.music.groove);
  });
});
