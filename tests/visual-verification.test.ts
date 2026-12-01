import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ inspect: vi.fn() }));
vi.mock("@/services/openai/openai-service", () => ({
  getOpenAI: () => ({}),
  inspectGraphicWithOpenAI: mocks.inspect,
}));

import { verifyGraphicText } from "@/services/visuals/visual-service";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

beforeEach(() => {
  mocks.inspect.mockReset();
  mocks.inspect.mockResolvedValue({ text: "PASS", usage: { model: "test", inputTokens: 0, outputTokens: 0, usd: 0 } });
});

describe("card verification", () => {
  it("verifies the chosen performers instead of rejecting people", async () => {
    await verifyGraphicText(cfg, Buffer.from("image"), { recipient: "Kasia" }, { kind: "duet", lead: "male" });
    const instruction = mocks.inspect.mock.calls[0][2] as string;
    expect(instruction).toContain("one man and one woman");
    expect(instruction).toContain("never cover any lettering");
    expect(instruction).toContain("beside, above or behind the dedication badge");
    expect(instruction).not.toContain("remain at the sides");
    expect(instruction).not.toContain("There must be no people");
  });

  it("still rejects people on cards without a performer lineup", async () => {
    await verifyGraphicText(cfg, Buffer.from("image"), { recipient: "Kasia" });
    expect(mocks.inspect.mock.calls[0][2]).toContain("There must be no people");
  });

  it("rejects cards whose badge reaches into the karaoke area", async () => {
    await verifyGraphicText(cfg, Buffer.from("image"), { recipient: "Kasia" });
    expect(mocks.inspect.mock.calls[0][2]).toContain("entirely above the bottom fifth of the image");
  });

  it("tolerates capitalisation and wish order, and asks for anatomy and reasons", async () => {
    await verifyGraphicText(cfg, Buffer.from("image"), { recipient: "Kasia" }, { kind: "duet", lead: "male" });
    const instruction = mocks.inspect.mock.calls[0][2] as string;
    expect(instruction).toContain('not "z okazji Imienin"');
    expect(instruction).toContain("Do not fail for other capitalisation");
    expect(instruction).toContain("extra or missing arm or hand");
    expect(instruction).toContain("FAIL: followed by the failed rules");
  });

  it("passes only on a PASS verdict", async () => {
    mocks.inspect.mockResolvedValueOnce({ text: "FAIL: wish placement", usage: { model: "t", inputTokens: 0, outputTokens: 0, usd: 0 } });
    expect((await verifyGraphicText(cfg, Buffer.from("i"), { recipient: "Kasia" })).ok).toBe(false);
    mocks.inspect.mockResolvedValueOnce({ text: "PASS", usage: { model: "t", inputTokens: 0, outputTokens: 0, usd: 0 } });
    expect((await verifyGraphicText(cfg, Buffer.from("i"), { recipient: "Kasia" })).ok).toBe(true);
  });
});
