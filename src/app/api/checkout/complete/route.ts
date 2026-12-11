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
import { getStripe, markOrderPaid } from "@/lib/payments";
import { hashToken } from "@/lib/security/tokens";

export const runtime = "nodejs";
// Payment confirmation starts production inside this request (see startProduction).
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    return NextResponse.json({ error: "Nieprawidłowa sesja płatności." }, { status: 400 });
  }
  let fallbackToken: string | undefined;
  try {
    const pendingCookie = request.cookies.get(pendingCookieName(sessionId))?.value;
    if (!pendingCookie) {
      return NextResponse.json({ error: "Brak potwierdzenia w tej przeglądarce. Otwórz link otrzymany e-mailem." }, { status: 401 });
    }
    const pending = decodeCheckoutConfirmation(pendingCookie);
    fallbackToken = pending.orderToken;
    const stripe = getStripe();
    if (!stripe) throw new Error("Płatności nie są skonfigurowane.");
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const token = session.metadata?.rawToken;
    const tokenHash = session.metadata?.tokenHash;
    if (!token || !tokenHash || hashToken(token) !== tokenHash || token !== pending.orderToken) {
      return NextResponse.json({ error: "Nie udało się potwierdzić zamówienia." }, { status: 400 });
    }
    const order = await orderStore.findByTokenHashAsync(tokenHash);
    if (!order || session.client_reference_id !== order.id || pending.orderId !== order.id) {
      return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
    }
    const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
    if (session.payment_status !== "paid" || (order.paymentStatus !== "pending" && order.paymentStatus !== "paid")) {
      const response = NextResponse.redirect(`${site}/zamowienie/${encodeURIComponent(token)}`, 303);
      response.cookies.set(pendingCookieName(sessionId), "", { path: "/", maxAge: 0 });
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    await markOrderPaid(order, token, { provider: "stripe", sessionId });
    if (!session.amount_total || session.currency?.toUpperCase() !== "PLN") {
      throw new Error("Stripe nie zwrócił prawidłowej kwoty i waluty.");
    }
    const eventId = purchaseEventId(order.id);
    const response = NextResponse.redirect(`${site}/potwierdzenie?e=${eventId}`, 303);
    response.cookies.set(confirmationCookieName(eventId), encodeCheckoutConfirmation({
      orderId: order.id,
      orderToken: token,
      amountGrosze: session.amount_total,
      currency: "PLN",
      expiresAt: Date.now() + CHECKOUT_CONFIRMATION_MAX_AGE * 1000,
    }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: CHECKOUT_CONFIRMATION_MAX_AGE,
    });
    response.cookies.set(pendingCookieName(sessionId), "", { path: "/", maxAge: 0 });
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[checkout] Nie udało się potwierdzić płatności:", error);
    if (fallbackToken) {
      const response = NextResponse.redirect(`${APP_CONFIG.siteUrl}/zamowienie/${encodeURIComponent(fallbackToken)}`, 303);
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    return NextResponse.json({ error: "Nie udało się potwierdzić płatności. Odśwież stronę lub sprawdź wiadomość e-mail." }, { status: 503 });
  }
}
