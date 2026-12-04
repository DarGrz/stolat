import { describe, expect, it } from "vitest";
import { signForLink, verifyLinkSignature } from "@/lib/security/crypto";

describe("signed links", () => {
  it("accepts its own signature and nothing else", () => {
    const s = signForLink("payu-return", "order-1");
    expect(verifyLinkSignature("payu-return", "order-1", s)).toBe(true);
    expect(verifyLinkSignature("payu-return", "order-2", s)).toBe(false);
    expect(verifyLinkSignature("other", "order-1", s)).toBe(false);
    expect(verifyLinkSignature("payu-return", "order-1", null)).toBe(false);
    expect(verifyLinkSignature("payu-return", "order-1", "x")).toBe(false);
  });
});
