import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { confirmPayUPayment } from "@/lib/payments";
import { payuConfig, verifyPayUSignature, type PayUOrder } from "@/services/payments/payu";

export const runtime = "nodejs";
// A completed payment starts production inside this request (see startProduction).
export const maxDuration = 300;

/**
 * PayU notifications about a payment's status. Signed with the second key; PayU resends until
 * it gets HTTP 200. The status is then read back from PayU before the order is marked paid.
 */
export async function POST(request: Request) {
  const cfg = payuConfig();
  if (!cfg) return NextResponse.json({ error: "PayU nie jest skonfigurowane." }, { status: 503 });
  const raw = await request.text();
  if (!verifyPayUSignature(raw, request.headers.get("openpayu-signature"), cfg.md5Key)) {
    console.warn("[payu] notification with an invalid signature rejected");
    return NextResponse.json({ error: "Nieprawidłowy podpis." }, { status: 401 });
  }
  let payment: PayUOrder | undefined;
  try {
    payment = (JSON.parse(raw) as { order?: PayUOrder }).order;
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });
  }
  // Unknown or not completed payments need no action; answer 200 so PayU stops resending.
  // WAITING_FOR_CONFIRMATION: paid, waiting for our receipt (automatic receipt off) — receive it.
  if (!payment?.extOrderId || (payment.status !== "COMPLETED" && payment.status !== "WAITING_FOR_CONFIRMATION")) {
    return NextResponse.json({ ok: true });
  }
  const order = await orderStore.findByIdAsync(payment.extOrderId.split(".")[0]);
  if (!order) return NextResponse.json({ ok: true });
  try {
    await confirmPayUPayment(order, payment);
  } catch (error) {
    console.error("[payu] confirming payment failed:", order.id, error);
    // Let PayU resend the notification later.
    return NextResponse.json({ error: "Spróbuj ponownie." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
