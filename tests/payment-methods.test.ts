import { describe, expect, it } from "vitest";
import { listLabel, stripeMethodsLabel } from "@/lib/payment-methods";

describe("payment methods line", () => {
  it("lists Stripe's enabled methods in our order, wallets last", () => {
    expect(stripeMethodsLabel(new Set(["apple_pay", "blik", "card", "google_pay", "revolut_pay"])))
      .toBe("BLIK, karta, Revolut Pay, Google Pay lub Apple Pay.");
  });
  it("falls back when nothing we know is on", () => {
    expect(stripeMethodsLabel(new Set(["link"]))).toBe("BLIK, karta, Google Pay lub Apple Pay.");
  });
  it("adds PayU's online transfer after the card when PayU stands next to Stripe", () => {
    expect(stripeMethodsLabel(new Set(["apple_pay", "blik", "card", "google_pay", "revolut_pay"]), true))
      .toBe("BLIK, karta, przelew online, Revolut Pay, Google Pay lub Apple Pay.");
  });
  it("joins one or two names", () => {
    expect(listLabel(["karta"])).toBe("Karta.");
    expect(listLabel(["BLIK", "karta"])).toBe("BLIK lub karta.");
  });
});
