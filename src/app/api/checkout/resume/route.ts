import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { orderStore } from "@/lib/orders-store";
import { createPaymentSession, embeddedStripeKey, payuAlongside, pendingCookieOptions } from "@/lib/payment-session";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { hashToken } from "@/lib/security/tokens";

export const runtime = "nodejs";

/** How long the payment link stays valid: unpaid orders are switched off 48 hours after they were placed. */
const RESUME_HOURS = 48;

function redirect(url: string) {
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * "Dokończ zamówienie" from the payment reminder: opens a new payment page for the same,
 * still unpaid order. A paid order goes to its order page instead.
 */
export async function GET(request: Request) {
  const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const token = new URL(request.url).searchParams.get("t") ?? "";
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) return redirect(`${site}/#zamow`);
  const ip = getClientIp(request);
  if (!rateLimit(`resume:${ip}`, 10, 10 * 60 * 1000).ok) return redirect(`${site}/#zamow`);

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order) return redirect(`${site}/#zamow`);
  const orderPage = `${site}/zamowienie/${encodeURIComponent(token)}`;
  if (order.paymentStatus !== "pending") return redirect(orderPage);
  // Switched off after 48 h: the order page says so and offers a new order.
  if (order.fulfillmentStatus === "cancelled" || Date.now() - new Date(order.createdAt).getTime() > RESUME_HOURS * 60 * 60 * 1000) return redirect(orderPage);

  const params = new URL(request.url).searchParams;
  // "payu=1": the customer chose PayU next to Stripe (bank transfers, PayU's BLIK).
  const payu = params.get("payu") === "1" && payuAlongside();
  // The payment form sits on the order page: open it there ("hosted=1" still goes to the payment site).
  if (!payu && embeddedStripeKey() && params.get("hosted") !== "1") return redirect(`${orderPage}?zaplac=1`);

  try {
    const payment = await createPaymentSession(order, token, ip, true, payu ? "payu" : undefined);
    const response = redirect(payment.checkoutUrl.startsWith("http") ? payment.checkoutUrl : `${site}${payment.checkoutUrl}`);
    if (payment.cookie) response.cookies.set(payment.cookie.name, payment.cookie.value, pendingCookieOptions(payment.cookie.maxAge));
    return response;
  } catch (error) {
    console.error("[resume] payment page failed:", order.id, error);
    return redirect(orderPage);
  }
}
