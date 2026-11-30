import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ inspect: vi.fn() }));
vi.mock("@/services/openai/openai-service", () => ({
  getOpenAI: () => ({}),
  inspectGraphicWithOpenAI: mocks.inspect,
}));

import { verifyGraphicText } from "@/services/visuals/visual-service";

beforeEach(() => {
  mocks.inspect.mockReset();
  mocks.inspect.mockResolvedValue({ text: "PASS", usage: { model: "test", inputTokens: 0, outputTokens: 0, usd: 0 } });
});

describe("card verification", () => {
  it("verifies the chosen performers instead of rejecting people", async () => {
    await verifyGraphicText(Buffer.from("image"), { recipient: "Kasia" }, { kind: "duet", lead: "male" });
    const instruction = mocks.inspect.mock.calls[0][1] as string;
    expect(instruction).toContain("one man and one woman");
    expect(instruction).toContain("without covering any lettering");
    expect(instruction).not.toContain("There must be no people");
  });

  it("still rejects people on cards without a performer lineup", async () => {
    await verifyGraphicText(Buffer.from("image"), { recipient: "Kasia" });
    expect(mocks.inspect.mock.calls[0][1]).toContain("There must be no people");
  });

  it("rejects cards whose badge reaches into the karaoke area", async () => {
    await verifyGraphicText(Buffer.from("image"), { recipient: "Kasia" });
    expect(mocks.inspect.mock.calls[0][1]).toContain("entirely above the bottom quarter of the image");
  });
});
