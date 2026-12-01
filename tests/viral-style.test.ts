import { describe, expect, it } from "vitest";
import { RECIPIENT_PROFILES, buildMusicStyle } from "@/workflows/production/profiles";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

describe("short-video friendly songs", () => {
  it("asks for a sing-along hook in the very first line", () => {
    expect(cfg.lyrics.system).toContain("Pierwszy wers piosenki");
    expect(cfg.lyrics.system).toContain("TikTok");
    // The form rules stay as they are.
    expect(cfg.lyrics.system).toContain("Rymy AABB w refrenie.");
  });

  it("uses a danceable beat from the first second and keeps the chorus-first start", () => {
    const music = buildMusicStyle(cfg, RECIPIENT_PROFILES.mama);
    expect(music.style).toMatch(/^Vocals start at 0:00 with the chorus/);
    expect(music.style).toContain("120 BPM");
    expect(music.style).toContain("punchy drums");
    expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.mama, true).style).toContain("celebratory pop");
  });
});
