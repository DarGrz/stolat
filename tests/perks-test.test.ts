import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PERK_VARIANTS, perksVariantFor } from "@/lib/perks-test";

describe("perks A/B test", () => {
  it("always gives an order the same version", () => {
    const id = randomUUID();
    expect(perksVariantFor(id)).toBe(perksVariantFor(id));
  });
  it("spreads orders over every version", () => {
    const counts = PERK_VARIANTS.map(() => 0);
    for (let i = 0; i < 5000; i++) counts[perksVariantFor(randomUUID())]++;
    for (const c of counts) expect(c).toBeGreaterThan(800);
  });
  it("has three perks in each version, one of them about the link", () => {
    for (const v of PERK_VARIANTS) {
      expect(v.perks).toHaveLength(3);
      expect(v.perks.filter((p) => p.link)).toHaveLength(1);
    }
  });
});
