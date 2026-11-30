import { describe, expect, it } from "vitest";
import { LYRICS_SYSTEM_PROMPT } from "@/services/openai/openai-service";
import { RECIPIENT_PROFILES, buildMusicStyle } from "@/workflows/production/profiles";

describe("short-video friendly songs", () => {
  it("asks for a sing-along hook in the very first line", () => {
    expect(LYRICS_SYSTEM_PROMPT).toContain("Pierwszy wers piosenki");
    expect(LYRICS_SYSTEM_PROMPT).toContain("TikTok");
    // The form rules stay as they are.
    expect(LYRICS_SYSTEM_PROMPT).toContain("Rymy AABB w refrenie.");
  });

  it("uses a danceable beat from the first second and keeps the chorus-first start", () => {
    const music = buildMusicStyle(RECIPIENT_PROFILES.mama);
    expect(music.style).toMatch(/^Vocals start at 0:00 with the chorus/);
    expect(music.style).toContain("120 BPM");
    expect(music.style).toContain("punchy drums");
    expect(buildMusicStyle(RECIPIENT_PROFILES.mama, true).style).toContain("celebratory pop");
  });
});
