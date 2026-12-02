import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { aiConfigSchema } from "@/lib/ai-config/schema";
import { buildGraphicPrompt, performerVariety } from "@/workflows/production/profiles";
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
