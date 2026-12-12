import { describe, expect, it } from "vitest";
import { occasionProps } from "@/lib/occasion-props";
import { anatomyFor, buildAnimationPrompt, performerDescription } from "@/workflows/production/profiles";
import seed from "../supabase/seed/ai-config-v1.json";
import { PROPS_LOOK } from "@/lib/ai-config/props-look";
import { aiConfigSchema, validateAiConfig } from "@/lib/ai-config/schema";

const DEFAULT_AI_CONFIG = aiConfigSchema.parse(seed);

describe("props by occasion", () => {
  it("follows the owner's table", () => {
    expect(occasionProps({ occasionType: "urodziny" })).toMatchObject({ female: "a bouquet of flowers", male: "a glass of champagne" });
    expect(occasionProps({ occasionType: "imieniny" }).female).toBe("a bouquet of tulips");
    expect(occasionProps({ occasionType: "custom", customOccasion: "Na przeprosiny" }).scenery).toBe("a calm, peaceful garden");
    expect(occasionProps({ occasionType: "custom", customOccasion: "Rocznica" }).scenery).toBe("candles in an elegant interior");
    expect(occasionProps({ occasionType: "custom", customOccasion: "Święta" }).male).toBe("a wrapped Christmas gift");
    expect(occasionProps({ occasionType: "custom", customOccasion: "Bez okazji" })).toMatchObject({ female: "a colourful bouquet", male: "a wrapped gift" });
  });

  const props = { female: "a bouquet of tulips", male: "a glass of champagne", scenery: "a blooming garden" };
  const withLook = { ...DEFAULT_AI_CONFIG, propsLook: PROPS_LOOK };

  it("draws no instruments only with a config that has propsLook", () => {
    const duet = { kind: "duet" as const, lead: "male" as const, props };
    expect(performerDescription(DEFAULT_AI_CONFIG, duet)).toBe(DEFAULT_AI_CONFIG.card.performers.duet);
    expect(performerDescription(withLook, duet)).toContain("the woman holds a bouquet of tulips, the man holds a glass of champagne");
    expect(performerDescription(withLook, { kind: "solo", lead: "female", props })).toContain("holding a bouquet of tulips");
    expect(anatomyFor(withLook, duet)).toContain("no instruments");
    expect(buildAnimationPrompt(withLook, "urodzin", 8, duet)).not.toMatch(/play their instruments/);
  });

  it("keeps instruments for a band or an orchestra", () => {
    expect(performerDescription(withLook, { kind: "orchestra", lead: "male", props })).toBe(performerDescription(DEFAULT_AI_CONFIG, { kind: "orchestra", lead: "male" }));
  });

  it("is a valid config", () => {
    expect(validateAiConfig(withLook).ok).toBe(true);
  });
});
