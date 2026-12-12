import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { APP_CONFIG } from "@/lib/config";
import { changeOrderEmail, checkNewEmail, customerChangesLeft } from "@/lib/order-email";

/**
 * The customer corrects the e-mail on the order page (the private link is the proof it is them):
 * a delivered song goes again to the new address. A few changes per order; then: write to us.
 */
export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const limit = rateLimit(`order-email:${getClientIp(request)}`, 6, 60 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Zbyt wiele prób. Spróbuj za chwilę." }, { status: 429 });
  if (!token || token.length < 16) return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order || order.createdByAdmin || order.freeSong || order.fulfillmentStatus === "cancelled") {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }
  if (customerChangesLeft(order) === 0) {
    return NextResponse.json({ error: `Adres zmieniano już kilka razy. Napisz do nas: ${APP_CONFIG.supportEmail}, poprawimy go.` }, { status: 409 });
  }
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const check = await checkNewEmail(body?.email);
  if (!check.ok) return NextResponse.json({ error: check.error, suggestion: check.suggestion }, { status: 400 });
  if (check.email.toLowerCase() === order.email.toLowerCase()) return NextResponse.json({ ok: true, email: order.email, resent: false });
  try {
    const result = await changeOrderEmail(order, check.email, "klient");
    if (result.resendError) console.error("[order-email] resend", order.id, result.resendError);
    return NextResponse.json({ ok: true, email: result.order.email, resent: result.resent, changesLeft: customerChangesLeft(result.order) });
  } catch (err) {
    console.error("[order-email]", order.id, err);
    return NextResponse.json({ error: "Nie udało się zmienić adresu. Spróbuj jeszcze raz." }, { status: 500 });
  }
}
