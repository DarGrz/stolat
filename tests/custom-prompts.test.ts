import { describe, expect, it } from "vitest";
import { adminOrderSchema } from "@/lib/validation/admin-order";
import {
  RECIPIENT_PROFILES,
  buildAnimationPrompt,
  buildGraphicPrompt,
  buildMusicStyle,
} from "@/workflows/production/profiles";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

const dedication = { recipient: "Marek", occasion: "Urodziny" };

describe("custom prompts", () => {
  it("adds the art direction and lifts the no-people rule", () => {
    const prompt = buildGraphicPrompt(cfg, { dedication, seed: "s", customScene: "brunetka w czerwonej sukience" });
    expect(prompt).toContain("brunetka w czerwonej sukience");
    expect(prompt).not.toContain("No people");
    expect(buildGraphicPrompt(cfg, { dedication, seed: "s" })).toContain("No people");
  });

  it("replaces the music genre but keeps the chorus-first start and vocal gender", () => {
    const profile = RECIPIENT_PROFILES.partner;
    const music = buildMusicStyle(cfg, profile, false, undefined, "energetic rock, distorted guitars");
    expect(music.style).toMatch(/^Vocals start at 0:00 with the chorus/);
    expect(music.style).toContain("energetic rock");
    expect(music.style).not.toContain("disco polo");
    expect(music.exclude).toContain("instrumental intro");
    expect(music.exclude).not.toContain("heavy metal");
    expect(buildMusicStyle(cfg, profile).exclude).toContain("heavy metal");
  });

  it("adds motion direction and keeps existing people in the animation", () => {
    const prompt = buildAnimationPrompt(cfg, "Urodziny", 8, undefined, { motion: "wiatr porusza sukienką", peopleAllowed: true });
    expect(prompt).toContain("wiatr porusza sukienką");
    expect(prompt).not.toContain("No people");
    expect(prompt).toContain("seamless");
  });

  it("drops empty prompt fields and limits their length", () => {
    const parsed = adminOrderSchema.parse({ recipientName: "Ola", prompts: { graphic: " ", music: "rock" } });
    expect(parsed.prompts).toEqual({ graphic: undefined, animation: undefined, music: "rock", lyrics: undefined });
    expect(adminOrderSchema.safeParse({ recipientName: "Ola", prompts: { music: "x".repeat(601) } }).success).toBe(false);
  });
});
