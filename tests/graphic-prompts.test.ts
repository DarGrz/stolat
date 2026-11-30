import { describe, expect, it } from "vitest";
import { buildAnimationPrompt, buildGraphicPrompt, buildMusicStyle, RECIPIENT_PROFILES, selectPerformance } from "@/workflows/production/profiles";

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

  it("chooses a reproducible lineup for the order", () => {
    const performance = selectPerformance("order-1", "male");
    expect(selectPerformance("order-1", "male")).toEqual(performance);
    const kinds = new Set(Array.from({ length: 100 }, (_, i) => selectPerformance(`order-${i}`, "male").kind));
    expect(kinds).toEqual(new Set(["solo", "duet", "orchestra"]));
  });

  it("places the selected performers beside unobstructed text on the initial card", () => {
    const stage = buildGraphicPrompt({ dedication, seed: "order-1", performance: { kind: "duet", lead: "male" } });
    const legacy = buildGraphicPrompt({ dedication, seed: "order-1" });
    expect(stage).toContain("already present near the side edges");
    expect(stage).toContain("one man and one woman");
    expect(stage).toContain("completely unobstructed and readable at thumbnail size");
    expect(stage).not.toContain("No people");
    expect(legacy).toContain("Still life and scenery only");
  });

  it.each([
    [{ kind: "solo", lead: "male" }, "male singer", "male lead vocal only", "female vocals"],
    [{ kind: "solo", lead: "female" }, "female singer", "female lead vocal only", "male vocals"],
    [{ kind: "orchestra", lead: "male" }, "male singer performing with an orchestra", "orchestral accompaniment", "female vocals"],
    [{ kind: "orchestra", lead: "female" }, "female singer performing with an orchestra", "orchestral accompaniment", "male vocals"],
    [{ kind: "duet", lead: "male" }, "one man and one woman", "one male and one female singer", null],
  ] as const)("matches animation performers and music for %o", (performance, visual, vocal, excluded) => {
    const animation = buildAnimationPrompt("Urodziny", 8, performance);
    const graphic = buildGraphicPrompt({ dedication, seed: "order-1", performance });
    const music = buildMusicStyle(RECIPIENT_PROFILES.przyjaciolka, false, performance);
    expect(animation).toContain("performers already visible at the sides");
    expect(animation).toContain("first two seconds of this animation");
    expect(animation).toContain("slightly overlap the outer edges");
    expect(animation).toContain(visual);
    expect(graphic).toContain(visual);
    expect(animation).toContain("elegant formal attire");
    expect(music.style).toContain(vocal);
    if (excluded) expect(music.exclude).toContain(excluded);
    else expect(music.exclude).not.toMatch(/female vocals|male vocals/);
  });

  it("keeps the previous animation for orders without a saved lineup", () => {
    const prompt = buildAnimationPrompt("Urodziny", 8);
    expect(prompt).toContain("No people");
    expect(prompt).toContain("the last frame should match the first frame");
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
