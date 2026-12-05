import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { createEmbeddedStripeSession, pendingCookieOptions } from "@/lib/payment-session";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { hashToken } from "@/lib/security/tokens";

export const runtime = "nodejs";

/** Unpaid orders are switched off 48 hours after they were placed. */
const PAYABLE_HOURS = 48;

/**
 * The Stripe payment panel on the order page: a new Checkout session (embedded) for a still
 * unpaid order, answered with the client secret the browser mounts.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!rateLimit(`embedded:${ip}`, 30, 10 * 60 * 1000).ok) {
    return NextResponse.json({ error: "Za dużo prób. Spróbuj za kilka minut." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { t?: unknown } | null;
  const token = typeof body?.t === "string" ? body.t : "";
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) return NextResponse.json({ error: "Nieprawidłowy link." }, { status: 400 });

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order) return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  if (order.paymentStatus !== "pending") return NextResponse.json({ error: "To zamówienie jest już opłacone." }, { status: 409 });
  if (order.fulfillmentStatus === "cancelled" || Date.now() - new Date(order.createdAt).getTime() > PAYABLE_HOURS * 60 * 60 * 1000) {
    return NextResponse.json({ error: "To zamówienie wygasło." }, { status: 410 });
  }

  try {
    const { clientSecret, cookie } = await createEmbeddedStripeSession(order, token);
    const response = NextResponse.json({ clientSecret }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(cookie.name, cookie.value, pendingCookieOptions(cookie.maxAge));
    return response;
  } catch (error) {
    console.error("[embedded] Stripe session failed:", order.id, error);
    return NextResponse.json({ error: "Nie udało się otworzyć płatności. Spróbuj ponownie." }, { status: 502 });
  }
}
