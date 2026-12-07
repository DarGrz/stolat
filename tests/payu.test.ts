import { createHash } from "crypto";
import { afterEach, describe, expect, it } from "vitest";
import { verifyPayUSignature } from "@/services/payments/payu";
import { payuPaysFor } from "@/lib/payments";
import type { OrderRecord } from "@/types/order";

const KEY = "b6ca15b0d1020e8094d9b5f8d163db54";
const body = JSON.stringify({ order: { orderId: "X1", extOrderId: "o-1", totalAmount: "2900", currencyCode: "PLN", status: "COMPLETED" } });
const md5 = createHash("md5").update(body + KEY).digest("hex");

describe("verifyPayUSignature", () => {
  it("accepts PayU's MD5 signature of body + second key", () => {
    expect(verifyPayUSignature(body, `sender=checkout;signature=${md5};algorithm=MD5;content=DOCUMENT`, KEY)).toBe(true);
  });

  it("rejects a changed body, a wrong key or a missing header", () => {
    expect(verifyPayUSignature(body.replace("2900", "100"), `sender=checkout;signature=${md5};algorithm=MD5;content=DOCUMENT`, KEY)).toBe(false);
    expect(verifyPayUSignature(body, `sender=checkout;signature=${md5};algorithm=MD5;content=DOCUMENT`, "other")).toBe(false);
    expect(verifyPayUSignature(body, null, KEY)).toBe(false);
  });

  it("accepts SHA-256 signatures too", () => {
    const sha = createHash("sha256").update(body + KEY).digest("hex");
    expect(verifyPayUSignature(body, `sender=checkout;signature=${sha};algorithm=SHA-256;content=DOCUMENT`, KEY)).toBe(true);
  });
});

describe("payuPaysFor", () => {
  const order = { id: "o-1", amountGrosze: 2900 } as OrderRecord;
  const payment = { orderId: "X1", extOrderId: "o-1", merchantPosId: "300746", totalAmount: "2900", currencyCode: "PLN", status: "COMPLETED" as const };

  it("matches our order, amount, currency and point of sale", () => {
    expect(payuPaysFor(order, payment, "300746")).toBe(true);
    expect(payuPaysFor(order, { ...payment, extOrderId: "o-1.mx3k2" }, "300746")).toBe(true);
    expect(payuPaysFor(order, { ...payment, extOrderId: "o-12" }, "300746")).toBe(false);
  });

  it("rejects another order, a smaller amount or another point of sale", () => {
    expect(payuPaysFor(order, { ...payment, extOrderId: "o-2" }, "300746")).toBe(false);
    expect(payuPaysFor(order, { ...payment, totalAmount: "100" }, "300746")).toBe(false);
    expect(payuPaysFor(order, payment, "999")).toBe(false);
  });
});

describe("payuAlongside", () => {
  const keys = ["PAYU_ALONGSIDE", "PAYMENT_PROVIDER", "PAYU_ENV", "PAYU_SANDBOX_POS_ID"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const set = (env: Partial<Record<(typeof keys)[number], string>>) => {
    for (const k of keys) {
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
    }
  };
  afterEach(() => set(saved as Record<string, string>));

  it("offers PayU next to Stripe only when switched on and PayU is configured", async () => {
    const { payuAlongside } = await import("@/lib/payment-session");
    set({ PAYU_ALONGSIDE: "true", PAYU_ENV: "sandbox" });
    expect(payuAlongside()).toBe(true);
    set({ PAYU_ENV: "sandbox" });
    expect(payuAlongside()).toBe(false);
    set({ PAYU_ALONGSIDE: "true", PAYU_ENV: "sandbox", PAYMENT_PROVIDER: "payu" });
    expect(payuAlongside()).toBe(false);
  });
});
