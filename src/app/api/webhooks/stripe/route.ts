import { NextResponse } from "next/server";
import Stripe from "stripe";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { sendOrderConfirmationEmail } from "@/services/email/email-service";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeSecret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;

  const rawBody = await request.text();
  if (!rawBody) {
    return NextResponse.json({ error: "Empty payload" }, { status: 400 });
  }

  // Fail closed: never accept unsigned events.
  if (!stripeSecret || !webhookSecret) {
    console.error("[stripe-webhook] Missing STRIPE_WEBHOOK_SECRET or Stripe secret key.");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = new Stripe(stripeSecret);
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid Stripe signature" }, { status: 400 });
  }

  if (!event.id) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  if (orderStore.hasProcessedWebhook(event.id)) {
    return NextResponse.json({ received: true, deduplicated: true });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const isPaid =
      event.type === "checkout.session.async_payment_succeeded" ||
      session.payment_status === "paid";

    const tokenHash = session.metadata?.tokenHash;
    const rawToken = session.metadata?.rawToken;

    if (isPaid && tokenHash) {
      const order = await orderStore.findByTokenHashAsync(tokenHash);
      if (order && order.paymentStatus !== "paid") {
        order.paymentStatus = "paid";
        order.fulfillmentStatus = "queued";
        order.productionState = "paid";
        order.updatedAt = new Date().toISOString();
        await orderStore.saveAsync(order);

        if (rawToken) {
          const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
          await sendOrderConfirmationEmail({
            to: order.email,
            recipientName: order.recipientName,
            orderUrl: `${siteUrl}/zamowienie/${rawToken}`,
          });
        }
      }
    }
  } else if (event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const tokenHash = session.metadata?.tokenHash;
    if (tokenHash) {
      const order = await orderStore.findByTokenHashAsync(tokenHash);
      if (order && order.paymentStatus === "pending") {
        order.paymentStatus = "failed";
        order.updatedAt = new Date().toISOString();
        await orderStore.saveAsync(order);
      }
    }
  }

  orderStore.markWebhookProcessed(event.id);
  return NextResponse.json({ received: true, deduplicated: false });
}
