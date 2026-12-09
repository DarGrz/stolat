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

describe("music by mood", () => {
  it("a moving era song becomes a ballad; the cheerful default is unchanged", () => {
    const perf = { kind: "orchestra", lead: "male", ensemble: "lata80" } as Performance;
    const moving = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, perf, undefined, false, "wzruszajaca").style;
    expect(moving).toContain("Stratocaster");
    expect(moving).toContain("ballad");
    expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, perf, undefined, false, "wesola"))
      .toEqual(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, perf));
    expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, undefined, undefined, false, "zabawna").style).toContain("playful");
  });

  it("a moving song drops the default groove (its tempo would fight the ballad); other moods keep it", () => {
    const moving = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, undefined, undefined, false, "wzruszajaca").style;
    expect(moving).toContain(cfg.music.base);
    expect(moving).not.toContain(cfg.music.groove);
    expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, undefined, undefined, false, "zabawna").style).toContain(cfg.music.groove);
  });

  it("an admin's own style gets no mood text", () => {
    expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, false, undefined, "jazz trio", false, "wzruszajaca").style).not.toContain("ballad");
  });
});

describe("era voice", () => {
  it("the eras are always sung by a man, also for a male recipient", async () => {
    const { performanceForMotif } = await import("@/lib/motif-performance");
    expect(performanceForMotif("lata80", "brat")?.lead).toBe("male");
    expect(performanceForMotif("lata60", "partner")?.lead).toBe("male");
    expect(performanceForMotif("lata80", "mama")?.lead).toBe("male");
  });
});
