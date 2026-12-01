import { readFileSync } from "fs";
import { expect, it, vi } from "vitest";
import { seedAiConfig } from "./helpers/ai-config";

const mocks = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent: mocks.generate }; },
  Type: { OBJECT: "OBJECT", STRING: "STRING", INTEGER: "INTEGER", ARRAY: "ARRAY" },
}));
process.env.GEMINI_API_KEY = "test";

import { generateSongLyrics } from "@/services/lyrics/lyrics-service";

const baseline = JSON.parse(readFileSync("tests/fixtures/prompts/gemini.json", "utf8"));

it("Gemini fallback lyrics requests match the previous code exactly", async () => {
  const cfg = seedAiConfig();
  mocks.generate.mockResolvedValue({ text: JSON.stringify({ title: "T", lyrics: "[Chorus]\nla", theme: "t", rhymeScheme: "AABB", syllables: 8 }) });
  for (const input of [
    { occasionType: "urodziny", recipientName: "Grzesiek", senderName: "Od dzieci", age: 50, hobbies: "wędkarstwo", musicStyle: "biesiadna", mood: "wesola", vocalPreference: "female", singerPerspective: "P1", seed: "a1b2c3d4e5f60718" },
    { occasionType: "custom", recipientName: "Ola", musicStyle: "biesiadna", mood: "wzruszajaca", vocalPreference: "duet", seed: "ffeeddccbbaa0099" },
  ]) {
    await generateSongLyrics(cfg, input as never).catch(() => undefined);
  }
  expect(JSON.parse(JSON.stringify(mocks.generate.mock.calls.map((c) => c[0])))).toEqual(baseline);
});
