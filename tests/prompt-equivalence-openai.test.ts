import { readFileSync } from "fs";
import { expect, it, vi } from "vitest";
import { seedAiConfig } from "./helpers/ai-config";

const mocks = vi.hoisted(() => ({ create: vi.fn(), generate: vi.fn(), edit: vi.fn() }));
vi.mock("openai", () => ({
  default: class { responses = { create: mocks.create }; images = { generate: mocks.generate, edit: mocks.edit }; },
  toFile: async () => "file",
}));
process.env.CHAT_GPT_API_KEY = "test";

import {
  generateImageWithOpenAI, editImageWithOpenAI, generateLyricsWithOpenAI,
  generateYouTubeMetaWithOpenAI, inflectCardLinesWithOpenAI,
} from "@/services/openai/openai-service";

const baseline = JSON.parse(readFileSync("tests/fixtures/prompts/openai.json", "utf8"));
const cfg = seedAiConfig();
const usage = { input_tokens: 1, output_tokens: 1 };

it("OpenAI requests (lyrics, card lines, YouTube metadata, images) match the previous code exactly", async () => {
  expect(cfg.lyrics.system).toBe(baseline.lyricsSystem);
  const lyricsRequests: unknown[] = [];
  mocks.create.mockImplementation(async (req: unknown) => {
    lyricsRequests.push(req);
    return { output_text: JSON.stringify({ title: "T", lyrics: "[Chorus]\nla" }), usage };
  });
  for (const input of [
    { recipientName: "Grzesiek", occasion: "Urodziny", relation: "tata", age: 50, hobbies: "wędkarstwo", dedication: "Od dzieci", mood: "wesola", perspective: "P1" },
    { recipientName: "Ola", relation: "mama", perspective: "P2", extraInstructions: "żartobliwie o spóźnianiu" },
  ]) await generateLyricsWithOpenAI(cfg, input);
  // "zakazane_tematy" (no children in songs) was added after the baseline; checked in lyrics-no-children.
  const withoutNewRule = JSON.stringify(lyricsRequests).replace(/,\\"zakazane_tematy\\":\\"[^\\]*\\"/g, "");
  expect(JSON.parse(withoutNewRule)).toEqual(baseline.lyricsRequests);

  const lineRequests: unknown[] = [];
  mocks.create.mockImplementation(async (req: unknown) => {
    lineRequests.push(req);
    return { output_text: JSON.stringify({ recipient: "dla Oli", occasion: "z okazji imienin", sender: "od mamy" }), usage };
  });
  await inflectCardLinesWithOpenAI(cfg, { recipient: "Ola", occasion: "imieniny", sender: "Mama" });
  expect(JSON.parse(JSON.stringify(lineRequests))).toEqual(baseline.lineRequests);

  const metaRequests: unknown[] = [];
  mocks.create.mockImplementation(async (req: unknown) => {
    metaRequests.push(req);
    return { output_text: JSON.stringify({ title: "t", description: "d", tags: [], hashtags: [] }), usage };
  });
  await generateYouTubeMetaWithOpenAI(cfg, { recipientName: "Ola", occasion: "Imieniny", songTitle: "S", lyricsExcerpt: "x", siteUrl: "https://www.stolatci.pl" } as never);
  await generateYouTubeMetaWithOpenAI(cfg, { recipientName: "Ola", songTitle: "S", lyricsExcerpt: "x", siteUrl: "https://www.stolatci.pl" } as never);
  expect(JSON.parse(JSON.stringify(metaRequests))).toEqual(baseline.metaRequests);

  mocks.generate.mockResolvedValue({ data: [{ b64_json: Buffer.from("png").toString("base64") }] });
  mocks.edit.mockResolvedValue({ data: [{ b64_json: Buffer.from("png").toString("base64") }] });
  await generateImageWithOpenAI(cfg, "P", "horizontal");
  await generateImageWithOpenAI(cfg, "P", "vertical");
  await editImageWithOpenAI(cfg, "P", Buffer.from("r"), "vertical");
  expect(mocks.generate.mock.calls.map((c) => c[0])).toEqual(baseline.imageRequests);
  expect(mocks.edit.mock.calls.map((c) => ({ ...c[0], image: "file" }))).toEqual(baseline.editRequests);
});
