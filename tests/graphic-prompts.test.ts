import { describe, expect, it } from "vitest";
import { buildGraphicPrompt } from "@/workflows/production/profiles";

describe("dedication card prompts", () => {
  const dedication = { recipient: "Kasia", occasion: "Urodziny", sender: "Od mamy" };

  it("uses a full, balanced horizontal composition while reserving the karaoke area", () => {
    const prompt = buildGraphicPrompt({ dedication, seed: "order-1", orientation: "horizontal" });
    expect(prompt).toContain("composed specifically for a full YouTube frame");
    expect(prompt).toContain("surrounded on multiple sides by rich, dimensional decorations");
    expect(prompt).toContain("Keep the bottom quarter quiet");
    expect(prompt).toContain("No people");
    expect(prompt).toContain("Niech spełniają się marzenia!");
  });

  it("varies the design across orders but keeps it reproducible for a given seed", () => {
    const prompt = (seed: string) => buildGraphicPrompt({ dedication, seed });
    expect(prompt("order-1")).toBe(prompt("order-1"));
    expect(new Set(Array.from({ length: 100 }, (_, i) => prompt(`order-${i}`))).size).toBeGreaterThanOrEqual(30);
  });

  it.each(["horizontal", "vertical"] as const)("varies scenery and decorative layouts in %s format", (orientation) => {
    const prompts = Array.from({ length: 100 }, (_, i) =>
      buildGraphicPrompt({ dedication, seed: `order-${i}`, orientation })
    );
    for (const scene of ["mountain landscape at sunset", "beach at dusk", "forest clearing", "river landscape", "peaceful garden", "navy starry sky"]) {
      expect(prompts.some((prompt) => prompt.includes(scene))).toBe(true);
    }
    for (const layout of ["floral wreath", "floral cascade", "diagonal ribbon", "oval floral frame"]) {
      expect(prompts.some((prompt) => prompt.includes(layout))).toBe(true);
    }
    for (const prompt of prompts) {
      expect(prompt).toContain("wrapped presents and champagne");
      expect(prompt).toContain("burgundy, gold and cream with deep navy accents");
      expect(prompt).toContain("clear, light cream area behind the large dedication");
      expect(prompt).toContain("No people");
      expect(prompt).toContain("Keep the bottom quarter quiet");
    }
  });

  it("retains portrait composition and does not invent an occasion", () => {
    const prompt = buildGraphicPrompt({ dedication: { recipient: "Monika" }, seed: "order-2", orientation: "vertical" });
    expect(prompt).toContain("Portrait 9:16");
    expect(prompt).toContain("do not mention or invent any occasion");
    expect(prompt).toContain("Wszystkiego, co daje radość!");
    expect(prompt).not.toContain("Style a spectacular ivory celebration cake");
  });

  it("keeps the text-free fallback and still includes gifts and champagne", () => {
    const prompt = buildGraphicPrompt({ dedication, seed: "order-3", withText: false });
    expect(prompt).toContain("No text or numbers. Leave the upper centre plain ivory");
    expect(prompt).toContain("wrapped presents and champagne");
    expect(prompt).not.toContain("Niech spełniają się marzenia!");
  });
});
