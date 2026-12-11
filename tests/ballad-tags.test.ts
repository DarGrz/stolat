import { describe, expect, it } from "vitest";
import { balladSectionTags } from "@/workflows/production/profiles";

describe("balladSectionTags", () => {
  it("gives each section its vocal direction and adds the outro", () => {
    const lyrics = "[Chorus]\na\n\n[Verse 1]\nb\n\n[Chorus]\na\n\n[Verse 2]\nc\n\n[Chorus]\na\n\n[Bridge]\nd\n\n[Chorus]\na\n\n[Final Chorus]\ne";
    const out = balladSectionTags(lyrics).match(/^\[[^\]]+\]/gm);
    expect(out).toEqual([
      "[Chorus - Emotional Lead Vocal, Layered Backing Vocals]",
      "[Verse 1 - Intimate Female Vocal]",
      "[Chorus - Rich Three-Part Vocal Harmonies]",
      "[Verse 2 - Soft Emotional Vocal]",
      "[Chorus - Rich Three-Part Vocal Harmonies]",
      "[Bridge - Emotional Build-Up, Angelic Backing Vocals]",
      "[Chorus - Powerful Full Choir, Rich Harmonies]",
      "[Final Chorus - Powerful Full Choir, Rich Harmonies]",
      "[Outro - Soft Choir, Gentle Piano]",
    ]);
  });

  it("names the man's voice when a man sings", () => {
    expect(balladSectionTags("[Verse 1]\nb", "male")).toContain("[Verse 1 - Intimate Male Vocal]");
  });
});
