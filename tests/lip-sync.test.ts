import { describe, expect, it } from "vitest";
import { lipScript, lipSyncPrompt, planLipSync, syllables } from "@/workflows/production/lip-sync";
import type { AlignedWord } from "@/workflows/production/timeline";

const LYRICS = "[Chorus]\nSto lat Ania\n\n[Verse 1]\nTort i kawa\n\n[Chorus]\nSto lat Ania\n\n[Chorus]\nSto lat Ania";

/** A chorus of 15 s every 30 s, a verse in between. */
function words(): AlignedWord[] {
  const out: AlignedWord[] = [];
  const chorus = (t: number) => {
    out.push({ word: "Sto ", startS: t, endS: t + 0.4 }, { word: "lat ", startS: t + 0.5, endS: t + 1 });
    out.push({ word: "Ania\n\n", startS: t + 14, endS: t + 15 });
  };
  chorus(2);
  out.push({ word: "Tort ", startS: 20, endS: 20.5 }, { word: "kawa\n\n", startS: 26, endS: 27 });
  chorus(32);
  chorus(48);
  return out;
}

describe("singing that follows the chorus", () => {
  it("splits Polish words into syllables", () => {
    expect(syllables("Edmundzie")).toBe("Ed-mun-dzie");
    expect(syllables("życzeniami")).toBe("ży-cze-nia-mi");
    expect(syllables("sto")).toBe("sto");
  });

  it("times the words inside the clip with the mouth closed in the gaps", () => {
    const script = lipScript(words(), 31.5);
    expect(script.split("\n")[0]).toBe("[00:00.00–00:00.50] (mouth closed, smiling)");
    expect(script).toContain("[00:00.50–00:00.90] sto".replace("sto", "Sto"));
  });

  it("makes clips for the second chorus and plays them in every chorus", () => {
    const plan = planLipSync(words(), LYRICS)!;
    expect(plan.windows.map((w) => w.start)).toEqual([31.5, 39.5]);
    const starts = plan.overlays.filter((o) => o.clip === 0).map((o) => o.at);
    expect(starts).toEqual([1.2, 31.2, 47.2]);
    // The second clip takes over exactly where the first ends, without a dissolve.
    const [a, b] = plan.overlays.filter((o) => o.at > 30 && o.at < 45);
    expect(b.at).toBe(a.at + a.duration);
    expect([a.fadeIn, b.fadeIn]).toEqual([true, false]);
    // Never into the verse that follows the first chorus.
    const first = plan.overlays.filter((o) => o.at < 20);
    expect(Math.max(...first.map((o) => o.at + o.duration))).toBeLessThanOrEqual(20);
    expect(first.at(-1)!.fadeOut).toBe(true);
  });

  it("no plan without chorus timing", () => {
    expect(planLipSync([], LYRICS)).toBeNull();
    expect(planLipSync(words(), "no tags")).not.toBeNull(); // untagged sections count as choruses
  });

  it("names the singers and forbids writing the lyrics", () => {
    const prompt = lipSyncPrompt({ kind: "duet", lead: "male" }, "[00:00.00–00:01.00] Sto");
    expect(prompt).toContain("duet");
    expect(prompt).toContain("never written");
  });
});

describe("duetVocalTags", () => {
  it("alternates the verses from the lead and gives every chorus to both", async () => {
    const { duetVocalTags } = await import("@/workflows/production/lip-sync");
    const out = duetVocalTags("[Chorus]\nA\n\n[Verse 1]\nB\n\n[Verse 2]\nC\n\n[Bridge]\nD\n\n[Final Chorus]\nE", "male");
    expect(out).toBe("[Chorus: Male and Female Vocals together, in unison]\nA\n\n[Verse 1: Male Vocal]\nB\n\n[Verse 2: Female Vocal]\nC\n\n[Bridge: Male Vocal]\nD\n\n[Final Chorus: Male and Female Vocals together, in unison]\nE");
  });
});
