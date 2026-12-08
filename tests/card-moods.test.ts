import { describe, expect, it } from "vitest";
import { playfulCardPrompt, playfulPerson, tenderCardPrompt, usesPlayfulCard, usesTenderCard } from "@/workflows/production/card-moods";
import { seedAiConfig } from "./helpers/ai-config";

const base = { mood: "zabawna", recipientName: "Ewa", recipientType: "mama", motif: { kind: "niespodzianka" } } as const;

describe("playful card (funny songs)", () => {
  it("only for a funny song's plain card", () => {
    expect(usesPlayfulCard(base)).toBe(true);
    expect(usesPlayfulCard({ ...base, mood: "wesola" })).toBe(false);
    expect(usesPlayfulCard({ ...base, performance: { kind: "solo", lead: "male" } })).toBe(false);
    expect(usesPlayfulCard({ ...base, customPrompts: { graphic: "x" } })).toBe(false);
  });

  it("a laughing adult of the recipient's sex, never a child", () => {
    expect(playfulPerson(base)).toEqual({ gender: "female", age: undefined });
    expect(playfulPerson({ ...base, recipientType: "tata", recipientName: "Jan", age: 60 })).toEqual({ gender: "male", age: 60 });
    expect(playfulPerson({ ...base, recipientType: "syn", recipientName: "Kuba" })).toBeUndefined();
    expect(playfulPerson({ ...base, age: 12 })).toBeUndefined();
    expect(playfulPerson({ ...base, motif: { kind: "tort" } })).toEqual({ gender: "female", age: undefined });
  });

  it("the prompt carries the dedication and the karaoke rule", () => {
    const cfg = seedAiConfig();
    const p = playfulCardPrompt(cfg, { dedication: { recipient: "Ewa", lines: { recipient: "dla Ewy" } }, orientation: "horizontal", person: { gender: "female" } });
    expect(p).toContain("dla Ewy");
    expect(p).toContain("woman");
    expect(p).toContain(cfg.card.captionArea);
  });

  it("a moving song's plain card has its own calm prompt, without people", () => {
    expect(usesTenderCard({ mood: "wzruszajaca" })).toBe(true);
    expect(usesTenderCard({ mood: "uroczysta" })).toBe(false);
    expect(usesTenderCard({ mood: "wzruszajaca", performance: { kind: "duet", lead: "male" } })).toBe(false);
    const p = tenderCardPrompt(seedAiConfig(), { dedication: { recipient: "Ewa", lines: { recipient: "dla Ewy" } }, orientation: "horizontal" });
    expect(p).toContain("dla Ewy");
    expect(p).toContain("Show no people.");
  });
});
