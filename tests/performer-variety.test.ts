import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { aiConfigSchema } from "@/lib/ai-config/schema";
import { buildGraphicPrompt, buildScenePrompt, performerVariety } from "@/workflows/production/profiles";
import seed from "../supabase/seed/ai-config-v1.json";

const base = aiConfigSchema.parse(seed);
const cfg = {
  ...base,
  card: {
    ...base.card,
    expressions: ["E1", "E2", "E3"],
    looksMale: ["M20", "M40", "M60"],
    looksFemale: ["F20", "F40", "F60"],
  },
};

describe("performer variety", () => {
  it("is the same for both formats and every retry of an order", () => {
    const id = randomUUID();
    const perf = { kind: "solo" as const, lead: "male" as const };
    const dedication = { recipient: "Ola", lines: { recipient: "dla Oli" } };
    const variety = performerVariety(cfg, perf, id);
    expect(variety).toMatch(/^The singer: M\d0\. Expression and gesture on this card: E\d\.$/);
    for (const [orientation, attempt] of [["horizontal", 1], ["vertical", 3]] as const) {
      expect(buildGraphicPrompt(cfg, { dedication, seed: `${id}:${orientation}:${attempt}`, orientation, performance: perf })).toContain(variety);
    }
  });

  it("gives a duet a matching pair and differs between orders", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const v = performerVariety(cfg, { kind: "duet", lead: "female" }, randomUUID());
      const [, m, f] = v.match(/M(\d0).*F(\d0)/) ?? [];
      expect(m).toBe(f);
      seen.add(v);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it("adds nothing when the configuration has no lists", () => {
    expect(performerVariety(base, { kind: "duet", lead: "male" }, randomUUID())).toBe("");
  });
});

describe("performers and scene people close to the recipient's age", () => {
  const aged = {
    ...base,
    card: {
      ...base.card,
      expressions: ["E1"],
      looksMale: ["in his late twenties, A", "in his mid-thirties, B", "in his mid-forties, C", "in his sixties, X"],
      looksFemale: ["in her late twenties, D", "in her mid-thirties, E", "in her mid-forties, F", "in her sixties, Y"],
    },
  };

  it("reads the age of a look", async () => {
    const { lookAge } = await import("@/workflows/production/profiles");
    expect(lookAge("in his late twenties, short hair")).toBe(28);
    expect(lookAge("in her fifties, grey bob")).toBe(55);
    expect(lookAge("tall, no age")).toBeNull();
  });

  it("keeps singers between 28 and 45, nearest the recipient's age, a matching duet included", () => {
    for (let i = 0; i < 40; i++) {
      const id = randomUUID();
      expect(performerVariety(aged, { kind: "solo", lead: "male" }, id, 80)).toContain("forties, C");
      expect(performerVariety(aged, { kind: "solo", lead: "female" }, id, 18)).toContain("twenties, D");
      const duet = performerVariety(aged, { kind: "duet", lead: "male" }, id, 36);
      expect(duet).toContain("thirties, B");
      expect(duet).toContain("thirties, E");
      expect(performerVariety(aged, { kind: "duet", lead: "male" }, id)).not.toMatch(/sixties/);
    }
  });

  it("tells scenes with people the recipient's age, at most 42, but not the finale", () => {
    const params = { seed: "x", recipientType: "mama" as const, age: 70, lyricImage: "Tea in the kitchen." };
    expect(buildScenePrompt(base, { ...params, role: "lyric-0" as never })).toContain("about 42 years old");
    expect(buildScenePrompt(base, { ...params, role: "lyric-0" as never })).toContain("Nobody shown is older than about 42");
    expect(buildScenePrompt(base, { ...params, role: "lyric-0" as never, age: 30 })).toContain("about 30 years old");
    expect(buildScenePrompt(base, { ...params, role: "finale" })).not.toContain("years old");
    expect(buildScenePrompt(base, { ...params, role: "lyric-0" as never, forceNoPeople: true })).not.toContain("years old");
    expect(buildScenePrompt(base, { ...params, role: "lyric-0" as never, age: undefined })).not.toContain("years old");
  });
});
