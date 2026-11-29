import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { runOrderFulfillment } from "@/workflows/fulfillment/run-fulfillment";

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Nieprawidłowy token." }, { status: 404 });
  }

  const order = orderStore.findByTokenHash(hashToken(token));
  if (!order) {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }

  // Block unpaid live fulfillment unless running in sandbox mode (no Stripe secret)
  const isSandbox = !process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY === "sk_test_replace_me";
  if (!isSandbox && order.paymentStatus !== "paid") {
    return NextResponse.json(
      { error: "Zamówienie nie zostało jeszcze opłacone." },
      { status: 402 }
    );
  }

  if (isSandbox && order.paymentStatus === "pending") {
    order.paymentStatus = "paid";
  }

  const updated = await runOrderFulfillment(order);

  return NextResponse.json({
    id: updated.id,
    paymentStatus: updated.paymentStatus,
    fulfillmentStatus: updated.fulfillmentStatus,
    lyricsResult: updated.lyricsResult,
    musicJob: updated.musicJob,
    youtubeResult: updated.youtubeResult,
  });
}
