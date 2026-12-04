import { describe, expect, it } from "vitest";
import { STREAM_OFF_AFTER_MS, effectiveConcertMode } from "@/lib/concert-option";

describe("Koncert Życzeń option in the order form", () => {
  const now = Date.parse("2026-12-04T22:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it("is offered while the stream reports", () => {
    expect(effectiveConcertMode("open", ago(5_000), now)).toBe("open");
    expect(effectiveConcertMode("paused", ago(5_000), now)).toBe("paused");
  });
  it("is hidden while the stream is off", () => {
    expect(effectiveConcertMode("open", ago(STREAM_OFF_AFTER_MS + 1), now)).toBe("hidden");
    expect(effectiveConcertMode("open", null, now)).toBe("hidden");
  });
  it("stays hidden when the admin hid it", () => {
    expect(effectiveConcertMode("hidden", ago(1_000), now)).toBe("hidden");
  });
});
