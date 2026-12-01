import { describe, expect, it } from "vitest";
import { buildAnimationPrompt, buildGraphicPrompt, buildMusicStyle, RECIPIENT_PROFILES, selectPerformance } from "@/workflows/production/profiles";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

describe("dedication card prompts", () => {
  const dedication = { recipient: "Kasia", occasion: "Urodziny", sender: "Od mamy" };

  it("uses a full, balanced horizontal composition while reserving the karaoke area", () => {
    const prompt = buildGraphicPrompt(cfg, { dedication, seed: "order-1", orientation: "horizontal" });
    expect(prompt).toContain("composed specifically for a full YouTube frame");
    expect(prompt).toContain("surrounded on multiple sides by rich, dimensional decorations");
    expect(prompt).toContain("all the way to the bottom edge of the frame");
    expect(prompt).toContain("No people");
    expect(prompt).toContain("Niech spełniają się marzenia!");
  });

  it("varies the design across orders but keeps it reproducible for a given seed", () => {
    const prompt = (seed: string) => buildGraphicPrompt(cfg, { dedication, seed });
    expect(prompt("order-1")).toBe(prompt("order-1"));
    expect(new Set(Array.from({ length: 100 }, (_, i) => prompt(`order-${i}`))).size).toBeGreaterThanOrEqual(30);
  });

  it.each(["horizontal", "vertical"] as const)("varies scenery and decorative layouts in %s format", (orientation) => {
    const prompts = Array.from({ length: 100 }, (_, i) =>
      buildGraphicPrompt(cfg, { dedication, seed: `order-${i}`, orientation })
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
      expect(prompt).toContain("all the way to the bottom edge of the frame");
    }
  });

  it("chooses a reproducible lineup for the order", () => {
    const performance = selectPerformance("order-1", "male");
    expect(selectPerformance("order-1", "male")).toEqual(performance);
    const kinds = new Set(Array.from({ length: 100 }, (_, i) => selectPerformance(`order-${i}`, "male").kind));
    expect(kinds).toEqual(new Set(["solo", "duet", "orchestra"]));
  });

  it("places the selected performers beside unobstructed text on the initial card", () => {
    const stage = buildGraphicPrompt(cfg, { dedication, seed: "order-1", performance: { kind: "duet", lead: "male" } });
    const legacy = buildGraphicPrompt(cfg, { dedication, seed: "order-1" });
    expect(stage).toContain("performers occupy the right third");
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
    const animation = buildAnimationPrompt(cfg, "Urodziny", 8, performance);
    const graphic = buildGraphicPrompt(cfg, { dedication, seed: "order-1", performance });
    const music = buildMusicStyle(cfg, RECIPIENT_PROFILES.przyjaciolka, false, performance);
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
    const prompt = buildAnimationPrompt(cfg, "Urodziny", 8);
    expect(prompt).toContain("No people");
    expect(prompt).toContain("the last frame should match the first frame");
  });

  it("retains portrait composition and does not invent an occasion", () => {
    const prompt = buildGraphicPrompt(cfg, { dedication: { recipient: "Monika" }, seed: "order-2", orientation: "vertical" });
    expect(prompt).toContain("Portrait 9:16");
    expect(prompt).toContain("do not mention or invent any occasion");
    expect(prompt).toContain("Wszystkiego, co daje radość!");
    expect(prompt).not.toContain("Style a spectacular ivory celebration cake");
  });

  it("keeps the text-free fallback and still includes gifts and champagne", () => {
    const prompt = buildGraphicPrompt(cfg, { dedication, seed: "order-3", withText: false });
    expect(prompt).toContain("No text or numbers. Leave the upper centre plain ivory");
    expect(prompt).toContain("wrapped presents and champagne");
    expect(prompt).not.toContain("Niech spełniają się marzenia!");
  });

  it("puts the performers on top, behind the dedication badge, in the 9:16 card", () => {
    const performance = { kind: "duet", lead: "male" } as const;
    const vertical = buildGraphicPrompt(cfg, { dedication, seed: "order-4", orientation: "vertical", performance });
    expect(vertical).toContain("upper part of the frame");
    expect(vertical).toContain("stand behind a large ornate oval or arched dedication badge");
    expect(vertical).toContain("one man and one woman");
    const horizontal = buildGraphicPrompt(cfg, { dedication, seed: "order-4", orientation: "horizontal", performance });
    expect(horizontal).not.toContain("upper part of the frame");
  });

  it.each([
    [{ kind: "duet", lead: "male" }, "Both singers stand side by side in the right part of the frame"],
    [{ kind: "solo", lead: "female" }, "The singer stands in the right part of the frame"],
    [{ kind: "orchestra", lead: "male" }, "musicians play softly in the background behind them"],
  ] as const)("puts 16:9 performers just behind the badge edges for %o", (performance, placement) => {
    const prompt = buildGraphicPrompt(cfg, { dedication, seed: "order-6", orientation: "horizontal", performance });
    expect(prompt).toContain("their bodies continuing down to the bottom edge of the frame");
    expect(prompt).toContain("Never cut a body off in mid-air");
    expect(prompt).toContain("arms and hands are fully visible, never behind the badge");
    expect(prompt).toContain("exactly two arms and two hands");
    expect(prompt).toContain(placement);
    expect(prompt).toContain("never cover any lettering");
    expect(prompt).toContain("all the way to the bottom edge of the frame");
  });

  it("fills both formats and their clips to the bottom edge", () => {
    for (const orientation of ["horizontal", "vertical"] as const) {
      const prompt = buildGraphicPrompt(cfg, { dedication, seed: "order-5", orientation });
      expect(prompt).toContain("all the way to the bottom edge");
      expect(prompt).not.toMatch(/bottom quarter quiet|karaoke area quiet/);
      expect(prompt).toContain("end no lower than three quarters of the image height");
    }
    expect(buildAnimationPrompt(cfg, "Urodziny", 8)).toContain("all the way to the bottom edge");
    expect(buildAnimationPrompt(cfg, "Urodziny", 8, { kind: "duet", lead: "male" })).toContain("all the way to the bottom edge");
  });


  it("writes the birthday number before the word", () => {
    const prompt = buildGraphicPrompt(cfg, { dedication: { recipient: "Ola", occasion: "urodziny", birthdayAge: 29 }, seed: "o" });
    expect(prompt).toContain('"z okazji 29. urodzin"');
  });
});
