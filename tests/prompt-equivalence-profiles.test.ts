import { readFileSync } from "fs";
import { describe, expect, it, vi } from "vitest";
import { animationCases, graphicCases, musicCases, PERFORMANCES, sceneCases, DEDICATIONS, RECIPIENTS } from "./prompt-cases";
import { seedAiConfig } from "./helpers/ai-config";

const mocks = vi.hoisted(() => ({ inspect: vi.fn() }));
vi.mock("@/services/openai/openai-service", () => ({ getOpenAI: () => ({}), inspectGraphicWithOpenAI: mocks.inspect }));

import {
  RECIPIENT_PROFILES, buildAnimationPrompt, buildGraphicPrompt, buildMusicStyle, buildScenePrompt,
  dedicationInstructions, performerDescription, recipientProfile, shortCardWish, HIGH_VOICE_EXCLUDE, LOW_FEMALE_VOICE,
} from "@/workflows/production/profiles";
import { verifyGraphicText, verifySceneAnatomy } from "@/services/visuals/visual-service";

/** Prompts produced by the code before they moved to the database (see tests/prompt-cases.ts). */
const baseline = JSON.parse(readFileSync("tests/fixtures/prompts/profiles.json", "utf8"));
const cfg = seedAiConfig();
// Added after the baseline was recorded (people in scenes at most 45); checked in performer-variety.
cfg.scenes.maxAgeHint = "";

describe("prompts from the database configuration match the previous code exactly", () => {
  it("card graphics", () => {
    graphicCases().forEach((c, i) => {
      // Deliberate fix: lowercase "urodziny" lost the birthday cake line in the old code.
      const expected = c.dedication.occasion === "urodziny"
        ? baseline.graphic[i].replace(cfg.card.otherOccasion, cfg.card.birthdayCake)
        : baseline.graphic[i];
      expect(buildGraphicPrompt(cfg, c), `case ${i}`).toBe(expected);
    });
  });
  it("animations", () => {
    animationCases().forEach((c, i) => expect(buildAnimationPrompt(cfg, c.occasion, c.seconds, c.performance, c.custom), `case ${i}`).toBe(baseline.animation[i]));
  });
  it("story scenes", () => {
    sceneCases().forEach((c, i) => expect(buildScenePrompt(cfg, c), `case ${i}`).toBe(baseline.scenes[i]));
  });
  it("music styles", () => {
    // Deliberate change: a woman sings low (a contralto, with high voices excluded).
    const low = (e: { style: string; exclude: string }) => e.style.includes(cfg.music.voiceFemale)
      ? { style: e.style.replace(cfg.music.voiceFemale, `${cfg.music.voiceFemale} ${LOW_FEMALE_VOICE}`), exclude: e.exclude.replace(cfg.music.excludeMaleVocals, `${cfg.music.excludeMaleVocals}, ${HIGH_VOICE_EXCLUDE}`) }
      : e;
    musicCases().forEach((c, i) => expect(buildMusicStyle(cfg, RECIPIENT_PROFILES[c.recipient], c.general, c.performance, c.customStyle), `case ${i}`).toEqual(low(baseline.music[i])));
    RECIPIENTS.forEach((r, i) => expect(buildMusicStyle(cfg, RECIPIENT_PROFILES[r])).toEqual(low(baseline.musicDefaultPerformance[i])));
  });
  it("dedications, performers, wishes and recipient wording", () => {
    DEDICATIONS.forEach((d, i) => expect(dedicationInstructions(cfg, d)).toBe(baseline.dedication[i]));
    PERFORMANCES.filter(Boolean).forEach((p, i) => expect(performerDescription(cfg, p!)).toBe(baseline.performers[i]));
    ["urodziny", "Imieniny", "barbórka", "Ślub", "rocznica", "Dzień Matki", undefined].forEach((o, i) => expect(shortCardWish(cfg, o)).toBe(baseline.wishes[i]));
    RECIPIENTS.forEach((r, i) => {
      const p = recipientProfile(cfg, r);
      // Since "Żona" and "Mąż" have their own tiles, "Partnerka" and "Partner" no longer mean a spouse.
      if (r === "partnerka" || r === "partner") {
        expect(p.perspective).toBe(baseline.profiles[i].perspective);
        expect(p.relation).toMatch(r === "partnerka" ? /^partnerka .*nie żona/ : /^partner .*nie mąż/);
        return;
      }
      expect({ relation: p.relation, perspective: p.perspective }).toEqual(baseline.profiles[i]);
    });
  });
  it("graphic checks", async () => {
    mocks.inspect.mockResolvedValue({ text: "PASS", usage: { model: "m", inputTokens: 0, outputTokens: 0, usd: 0 } });
    let i = 0;
    for (const d of DEDICATIONS) {
      for (const p of PERFORMANCES) {
        for (const peopleAllowed of [false, true]) {
          mocks.inspect.mockClear();
          await verifyGraphicText(cfg, Buffer.from("x"), d, p, peopleAllowed);
          expect(mocks.inspect.mock.calls[0][2], `case ${i}`).toBe(baseline.verify[i++]);
        }
      }
    }
    mocks.inspect.mockClear();
    await verifySceneAnatomy(cfg, Buffer.from("x"));
    expect(mocks.inspect.mock.calls[0][2]).toBe(baseline.anatomy);
  });
});
