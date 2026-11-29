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

  // Payments are disabled until PAYMENTS_ENABLED=true is explicitly set
  const paymentsEnabled = process.env.PAYMENTS_ENABLED === "true";
  if (paymentsEnabled && order.paymentStatus !== "paid") {
    return NextResponse.json(
      { error: "Zamówienie nie zostało jeszcze opłacone." },
      { status: 402 }
    );
  }

  if (!paymentsEnabled && order.paymentStatus === "pending") {
    order.paymentStatus = "paid";
  }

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
