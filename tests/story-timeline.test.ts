import { describe, expect, it } from "vitest";
import { buildStoryTimeline, lyricPassages, lyricsSectionTags, type AlignedWord } from "@/workflows/production/timeline";
import { buildScenePrompt } from "@/workflows/production/profiles";
import { normalizeTimeline } from "../workers/video-renderer/story.mjs";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

const lyrics = ["[Chorus]", "a", "", "[Verse 1]", "b", "", "[Chorus]", "c", "", "[Verse 2]", "d", "", "[Chorus]", "e", "", "[Bridge]", "f", "", "[Chorus]", "g", "", "[Final Chorus]", "h"].join("\n");

/** Eight sections of 12 s each, starting at 2 s, with a 2 s instrumental gap between them. */
function words(): AlignedWord[] {
  const out: AlignedWord[] = [];
  for (let s = 0; s < 8; s++) {
    const t = 2 + s * 14;
    out.push({ word: "\nslowo ", startS: t, endS: t + 6 }, { word: s < 7 ? "koniec!\n\n" : "koniec!\n", startS: t + 6, endS: t + 12 });
  }
  return out;
}

const roles = ["occasion", "mood", "interest", "performers", "finale"] as const;
const label = (s: ReturnType<typeof buildStoryTimeline>[number]) => (s.kind === "card" ? "card" : roles[s.scene]);

describe("story timeline", () => {
  it("reads the section tags of the lyrics", () => {
    expect(lyricsSectionTags(lyrics)).toEqual(["chorus", "verse 1", "chorus", "verse 2", "chorus", "bridge", "chorus", "final chorus"]);
  });

  it("shows the card in choruses, two scenes per verse, performers in the bridge and the finale at the end", () => {
    const t = buildStoryTimeline({ words: words(), lyrics, scenes: [...roles] });
    expect(t.map((s) => [s.start, label(s)])).toEqual([
      [0, "card"],
      [14, "occasion"], [21, "mood"],
      [28, "card"],
      [42, "interest"], [49, "performers"],
      [56, "card"],
      [70, "performers"],
      [84, "card"],
      [107, "finale"],
    ]);
  });

  it("gives camera moves per role", () => {
    const t = buildStoryTimeline({ words: words(), lyrics, scenes: [...roles] });
    expect(t.find((s) => s.kind === "scene" && roles[s.scene] === "finale")).toMatchObject({ motion: "up" });
    expect(t.find((s) => s.kind === "scene" && roles[s.scene] === "occasion")).toMatchObject({ motion: "in" });
  });

  it("cuts the storyboard for the Short", () => {
    const t = buildStoryTimeline({ words: words(), lyrics, scenes: ["occasion", "mood"], until: 30 });
    expect(t.map((s) => s.start)).toEqual([0, 14, 21]);
  });

  it("is just the card without scenes", () => {
    expect(buildStoryTimeline({ words: words(), lyrics, scenes: [] })).toEqual([{ start: 0, kind: "card" }]);
  });

  it("falls back to a steady rhythm when the timing has no section marks", () => {
    const flat = [{ word: "la ", startS: 1, endS: 2 }, { word: "la", startS: 90, endS: 91 }];
    const t = buildStoryTimeline({ words: flat, scenes: ["occasion", "mood", "finale"] });
    expect(t[0]).toEqual({ start: 0, kind: "card" });
    expect(t.length).toBeGreaterThan(4);
    expect(label(t.at(-1)!)).not.toBe("card");
  });
});

describe("worker timeline normalisation", () => {
  it("drops invalid segments, starts with the card and adds end times", () => {
    const n = normalizeTimeline([
      { start: 20, kind: "scene", scene: 0, motion: "in" },
      { start: 10, kind: "scene", scene: 9, motion: "in" },
      { start: 30, kind: "card" },
      { start: 99, kind: "card" },
    ], 1, 60);
    expect(n).toEqual([
      { start: 0, kind: "card", end: 20 },
      { start: 20, kind: "scene", scene: 0, motion: "in", end: 30 },
      { start: 30, kind: "card", end: 60 },
    ]);
  });
});

describe("scene prompts", () => {
  const base = { seed: "o1", recipientType: "mama" as const, occasion: "urodziny" };
  it("keeps every scene text-free and full-frame", () => {
    for (const role of roles) {
      const p = buildScenePrompt(cfg, { ...base, role });
      expect(p).toContain("Absolutely no text");
      expect(p).toContain("fills the whole frame");
    }
  });

  it("uses the reference performers only in the performers scene", () => {
    const withLineup = buildScenePrompt(cfg, { ...base, role: "performers", performance: { kind: "duet", lead: "male" } });
    expect(withLineup).toContain("same performers as in the reference image");
    expect(withLineup).toContain("exactly two arms and two hands");
    expect(buildScenePrompt(cfg, { ...base, role: "performers" })).toContain("No people");
    expect(buildScenePrompt(cfg, { ...base, role: "occasion" })).toContain("birthday cake");
  });

  it("turns the client's interests into a scene and falls back to a toast", () => {
    expect(buildScenePrompt(cfg, { ...base, role: "interest", hobbies: "wędkarstwo" })).toContain('"wędkarstwo"');
    expect(buildScenePrompt(cfg, { ...base, role: "interest" })).toContain("champagne glasses clinking");
  });

  it("matches the mood scene to the relation", () => {
    expect(buildScenePrompt(cfg, { ...base, role: "mood", recipientType: "partnerka" })).toMatch(/romantic|pergola/);
    expect(buildScenePrompt(cfg, { ...base, role: "mood" })).toMatch(/living room|family garden/);
  });
});

describe("pictures from the lyrics", () => {
  const sung = ["[Chorus]", "a", "", "[Verse 1]", "kawa stygnie", "ciasto czeka", "w górach wiatr", "nad jeziorem", "",
    "[Chorus]", "c", "", "[Verse 2]", "tańczymy", "do rana", "fajerwerki", "nad miastem", "", "[Chorus]", "e", "",
    "[Bridge]", "f", "", "[Chorus]", "g", "", "[Final Chorus]", "h"].join("\n");

  /** Like words(), but every section has four lines of 3 s. */
  function lineWords(): AlignedWord[] {
    const out: AlignedWord[] = [];
    for (let s = 0; s < 8; s++) {
      const t = 2 + s * 14;
      for (let l = 0; l < 4; l++) {
        const end = l === 3 ? (s < 7 ? "\n\n" : "\n") : "\n";
        out.push({ word: `wers${end}`, startS: t + l * 3, endS: t + l * 3 + 3 });
      }
    }
    return out;
  }

  it("splits the verses and the bridge into halves in sung order", () => {
    expect(lyricPassages(sung)).toEqual(["kawa stygnie / ciasto czeka", "w górach wiatr / nad jeziorem", "tańczymy / do rana", "fajerwerki / nad miastem", "f"]);
  });

  it("gives the bridge its own picture when it has one (no repeats, no performers still)", () => {
    const scenes = ["lyric-0", "lyric-1", "lyric-2", "lyric-3", "lyric-4", "finale"] as const;
    const t = buildStoryTimeline({ words: lineWords(), lyrics: sung, scenes: [...scenes] });
    const name = (s: (typeof t)[number]) => (s.kind === "card" ? "card" : scenes[s.scene]);
    expect(t.map((s) => [s.start, name(s)])).toEqual([
      [0, "card"],
      [14, "lyric-0"], [22, "lyric-1"],
      [28, "card"],
      [42, "lyric-2"], [50, "lyric-3"],
      [56, "card"],
      [70, "lyric-4"],
      [84, "card"],
      [107, "finale"],
    ]);
  });

  it("shows each half-verse picture while that half is sung", () => {
    const scenes = ["lyric-0", "lyric-1", "lyric-2", "lyric-3", "performers", "finale"] as const;
    const t = buildStoryTimeline({ words: lineWords(), lyrics: sung, scenes: [...scenes] });
    const name = (s: (typeof t)[number]) => (s.kind === "card" ? "card" : scenes[s.scene]);
    expect(t.map((s) => [s.start, name(s)])).toEqual([
      [0, "card"],
      [14, "lyric-0"], [22, "lyric-1"],
      [28, "card"],
      [42, "lyric-2"], [50, "lyric-3"],
      [56, "card"],
      [70, "performers"],
      [84, "card"],
      [107, "finale"],
    ]);
  });

  it("puts the lyric picture into the scene prompt", () => {
    const enabled = { ...cfg, production: { ...cfg.production, lyricScenesEnabled: true } };
    const prompt = buildScenePrompt(enabled, { role: "lyric-1", seed: "x", recipientType: "tata", lyricImage: "A cup of coffee next to cake." });
    expect(prompt).toContain("\"A cup of coffee next to cake.\"");
    expect(prompt).toContain("No people");
    expect(prompt).toContain(cfg.scenes.style);
  });
});

describe("people in scenes", () => {
  const people = "Attractive adults and animals may appear; never children.";
  const withPeople = { ...cfg, scenes: { ...cfg.scenes, noPeople: people } };

  it("uses the configured people rule in scenes, but never on the empty stage", () => {
    expect(buildScenePrompt(withPeople, { role: "mood", seed: "x", recipientType: "tata" })).toContain(people);
    const stage = buildScenePrompt(withPeople, { role: "performers", seed: "x", recipientType: "tata" });
    expect(stage).toContain(cfg.scenes.fallbackNoPeople);
    expect(stage).not.toContain(people);
  });

  it("falls back to a scene without people", () => {
    const p = buildScenePrompt(withPeople, { role: "finale", seed: "x", recipientType: "tata", forceNoPeople: true });
    expect(p).toContain("No people, faces, hands or silhouettes.");
    expect(p).not.toContain(people);
  });
});
