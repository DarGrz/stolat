import { describe, expect, it } from "vitest";
import { clipStyle } from "@/services/music/music-service";

describe("clipStyle", () => {
  it("keeps a short style", () => expect(clipStyle("warm pop, 124 BPM")).toBe("warm pop, 124 BPM"));
  it("cuts a long style at a phrase, within 1000", () => {
    const style = Array.from({ length: 60 }, (_, i) => `phrase number ${i}`).join(", ");
    const out = clipStyle(style);
    expect(out.length).toBeLessThanOrEqual(1000);
    expect(out.endsWith(",")).toBe(true);
  });
});
