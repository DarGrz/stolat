import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { runOrderFulfillment } from "@/workflows/fulfillment/run-fulfillment";
import { sendOrderConfirmationEmail } from "@/services/email/email-service";
import { APP_CONFIG } from "@/lib/config";

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Nieprawidłowy token." }, { status: 404 });
  }

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order) {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }

  // Sandbox auto-pay is allowed only outside production. In production an order
  // must be paid (confirmed by the signed Stripe webhook) before generation runs.
  const paymentsEnabled = process.env.PAYMENTS_ENABLED === "true";
  const sandboxAllowed = !paymentsEnabled && process.env.NODE_ENV !== "production";

  if (sandboxAllowed && order.paymentStatus === "pending") {
    order.paymentStatus = "paid";
    order.fulfillmentStatus = "queued";
  }

  if (order.paymentStatus !== "paid") {
    return NextResponse.json(
      { error: "Zamówienie nie zostało jeszcze opłacone." },
      { status: 402 }
    );
  }

  // Idempotency: generation may be started only once per order.
  if (order.fulfillmentStatus !== "queued" || order.lyricsResult || order.musicJob) {
    return NextResponse.json(
      { error: "Realizacja tego zamówienia została już uruchomiona." },
      { status: 409 }
    );
  }

  order.fulfillmentStatus = "generating_lyrics";
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);

  const updated = await runOrderFulfillment(order);
  const orderUrl = `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/zamowienie/${token}`;
  const emailResult = await sendOrderConfirmationEmail({
    to: updated.email,
    recipientName: updated.recipientName,
    orderUrl,
  });

  return NextResponse.json({
    id: updated.id,
    paymentStatus: updated.paymentStatus,
    fulfillmentStatus: updated.fulfillmentStatus,
    lyricsResult: updated.lyricsResult,
    musicJob: updated.musicJob,
    youtubeResult: updated.youtubeResult,
    emailResult,
  });
}
