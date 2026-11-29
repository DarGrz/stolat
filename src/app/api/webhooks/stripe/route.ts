import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (webhookSecret && !signature) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  // Raw body must be verified with stripe.webhooks.constructEvent in production.
  const rawBody = await request.text();
  if (!rawBody) {
    return NextResponse.json({ error: "Empty payload" }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody) as { id?: string; type?: string };
    if (!event.id) {
      return NextResponse.json({ error: "Invalid event" }, { status: 400 });
    }

    if (orderStore.hasProcessedWebhook(event.id)) {
      return NextResponse.json({ received: true, deduplicated: true });
    }

    orderStore.markWebhookProcessed(event.id);
    return NextResponse.json({ received: true, deduplicated: false });
  } catch {
    return NextResponse.json({ error: "Malformed webhook payload" }, { status: 400 });
  }
}
