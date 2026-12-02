import { NextRequest, NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import {
  CHECKOUT_CONFIRMATION_MAX_AGE,
  confirmationCookieName,
  decodeCheckoutConfirmation,
  encodeCheckoutConfirmation,
  pendingCookieName,
  purchaseEventId,
} from "@/lib/checkout-confirmation";
import { orderStore } from "@/lib/orders-store";
import { confirmPayUPayment } from "@/lib/payments";

export const runtime = "nodejs";
// A completed payment starts production inside this request (see startProduction).
export const maxDuration = 300;

function redirect(url: string) {
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * The customer comes back from PayU. Paid: the thank-you page (with the Meta purchase event,
 * as after Stripe). Not yet paid (a bank transfer can take a moment) or cancelled: the order
 * page, which shows the status and updates once PayU's notification arrives.
 */
export async function GET(request: NextRequest) {
  const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const orderId = new URL(request.url).searchParams.get("o") ?? "";
  const cookieName = pendingCookieName(`payu:${orderId}`);
  const cookie = request.cookies.get(cookieName)?.value;
  if (!cookie) return redirect(`${site}/#zamow`);
  let pending;
  try {
    pending = decodeCheckoutConfirmation(cookie);
  } catch {
    return redirect(`${site}/#zamow`);
  }
  const orderUrl = `${site}/zamowienie/${encodeURIComponent(pending.orderToken)}`;
  if (pending.orderId !== orderId) return redirect(orderUrl);
  try {
    let order = await orderStore.findByIdAsync(orderId);
    if (!order) return redirect(orderUrl);
    order = await confirmPayUPayment(order);
    if (order.paymentStatus !== "paid") return redirect(orderUrl);
    const eventId = purchaseEventId(order.id);
    const response = redirect(`${site}/potwierdzenie?e=${eventId}`);
    response.cookies.set(confirmationCookieName(eventId), encodeCheckoutConfirmation({
      orderId: order.id,
      orderToken: pending.orderToken,
      amountGrosze: order.amountGrosze,
      currency: "PLN",
      expiresAt: Date.now() + CHECKOUT_CONFIRMATION_MAX_AGE * 1000,
    }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: CHECKOUT_CONFIRMATION_MAX_AGE });
    response.cookies.set(cookieName, "", { path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    console.error("[payu] return check failed:", orderId, error);
    return redirect(orderUrl);
  }
}
