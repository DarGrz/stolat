import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  confirmationCookieName,
  decodeEventConfirmation,
  encodeCheckoutConfirmation,
  pendingCookieName,
  purchaseEventId,
} from "@/lib/checkout-confirmation";
import { hashToken } from "@/lib/security/tokens";

const mocks = vi.hoisted(() => ({
  retrieve: vi.fn(),
  find: vi.fn(),
  markPaid: vi.fn(),
  insert: vi.fn(),
}));
vi.mock("@/lib/orders-store", () => ({ orderStore: { findByTokenHashAsync: mocks.find } }));
vi.mock("@/lib/payments", () => ({
  getStripe: () => ({ checkout: { sessions: { retrieve: mocks.retrieve } } }),
  markOrderPaid: mocks.markPaid,
}));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({ from: () => ({ insert: mocks.insert }) }),
}));

import { GET as complete } from "@/app/api/checkout/complete/route";
import { GET as continueOrder } from "@/app/api/checkout/continue/route";
import { POST as claimPurchase } from "@/app/api/checkout/purchase-event/route";

const orderId = "9ac36713-8126-4680-9860-322115f266b8";
const token = "private-test-order-token";
const sessionId = "cs_test_123";
const eventId = purchaseEventId(orderId);
const pending = () => encodeCheckoutConfirmation({
  orderId, orderToken: token, amountGrosze: 2900, currency: "PLN", expiresAt: Date.now() + 60_000,
});
const request = (url: string, cookieName: string, cookie: string, method = "GET") =>
  new NextRequest(url, { method, headers: { cookie: `${cookieName}=${cookie}` } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.retrieve.mockResolvedValue({
    client_reference_id: orderId,
    payment_status: "paid",
    amount_total: 2900,
    currency: "pln",
    metadata: { rawToken: token, tokenHash: hashToken(token) },
  });
  mocks.find.mockResolvedValue({ id: orderId, paymentStatus: "pending" });
  mocks.markPaid.mockResolvedValue(undefined);
  mocks.insert.mockResolvedValue({ error: null });
});

describe("Meta purchase after Stripe", () => {
  it("verifies the paid session and keeps the private order token out of the tracking URL", async () => {
    const response = await complete(request(
      `https://www.stolatci.pl/api/checkout/complete?session_id=${sessionId}`,
      pendingCookieName(sessionId), pending(),
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`https://www.stolatci.pl/potwierdzenie?e=${eventId}`);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const cookie = response.cookies.get(confirmationCookieName(eventId))?.value;
    expect(cookie).toBeDefined();
    expect(cookie).not.toContain(token);
    expect(decodeEventConfirmation(cookie!, eventId).amountGrosze).toBe(2900);
    expect(mocks.markPaid).toHaveBeenCalledOnce();

    const next = await continueOrder(request(
      `https://www.stolatci.pl/api/checkout/continue?e=${eventId}`, confirmationCookieName(eventId), cookie!,
    ));
    expect(next.headers.get("location")).toBe(`https://www.stolatci.pl/zamowienie/${token}`);
  });

  it("never creates a conversion confirmation for unpaid or mismatched sessions", async () => {
    mocks.retrieve.mockResolvedValueOnce({
      client_reference_id: orderId, payment_status: "unpaid",
      metadata: { rawToken: token, tokenHash: hashToken(token) },
    });
    const unpaid = await complete(request(
      `https://www.stolatci.pl/api/checkout/complete?session_id=${sessionId}`, pendingCookieName(sessionId), pending(),
    ));
    expect(unpaid.headers.get("location")).toBe(`https://www.stolatci.pl/zamowienie/${token}`);
    expect(unpaid.cookies.get(confirmationCookieName(eventId))).toBeUndefined();
    expect(mocks.markPaid).not.toHaveBeenCalled();

    mocks.retrieve.mockResolvedValueOnce({
      client_reference_id: "another-order", payment_status: "paid",
      metadata: { rawToken: token, tokenHash: hashToken(token) },
    });
    const mismatch = await complete(request(
      `https://www.stolatci.pl/api/checkout/complete?session_id=${sessionId}`, pendingCookieName(sessionId), pending(),
    ));
    expect(mismatch.status).toBe(404);
    expect(mocks.markPaid).not.toHaveBeenCalled();
  });

  it("claims each purchase once and rejects invalid confirmation cookies", async () => {
    const cookieName = confirmationCookieName(eventId);
    const url = `https://www.stolatci.pl/api/checkout/purchase-event?e=${eventId}`;
    const first = await claimPurchase(request(url, cookieName, pending(), "POST"));
    expect(await first.json()).toEqual({ claimed: true });
    expect(mocks.insert).toHaveBeenCalledWith({ order_id: orderId });
    mocks.insert.mockResolvedValueOnce({ error: { code: "23505" } });
    const second = await claimPurchase(request(url, cookieName, pending(), "POST"));
    expect(await second.json()).toEqual({ claimed: false });
    const invalid = await claimPurchase(request(url, cookieName, "invalid", "POST"));
    expect(invalid.status).toBe(401);
  });

  it("returns the customer to the order if Stripe verification is unavailable", async () => {
    mocks.retrieve.mockRejectedValueOnce(new Error("Stripe unavailable"));
    const response = await complete(request(
      `https://www.stolatci.pl/api/checkout/complete?session_id=${sessionId}`, pendingCookieName(sessionId), pending(),
    ));
    expect(response.headers.get("location")).toBe(`https://www.stolatci.pl/zamowienie/${token}`);
    expect(mocks.markPaid).not.toHaveBeenCalled();
  });
});
