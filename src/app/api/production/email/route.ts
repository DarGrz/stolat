import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { internalSecret, sendReadyEmailForOrder } from "@/workflows/production/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Internal: the production runner (Railway, no SMTP) asks the site to send the ready e-mail. */
export async function POST(req: Request) {
  const header = req.headers.get("authorization") || "";
  const expected = `Bearer ${internalSecret()}`;
  if (header.length !== expected.length || !timingSafeEqual(Buffer.from(header), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { orderId } = (await req.json().catch(() => ({}))) as { orderId?: unknown };
  if (typeof orderId !== "string" || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return NextResponse.json({ error: "Invalid orderId" }, { status: 400 });
  }
  const order = await orderStore.findByIdAsync(orderId);
  if (!order || order.paymentStatus !== "paid") {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  // Only while the runner holds the e-mail step, so the endpoint cannot resend old orders.
  if (order.productionState !== "email_sending") {
    return NextResponse.json({ error: `Order is in state ${order.productionState}` }, { status: 409 });
  }
  try {
    await sendReadyEmailForOrder(order);
    return NextResponse.json({ sent: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "E-mail failed";
    console.error("[email] relay send failed:", orderId, message);
    return NextResponse.json({ error: message.slice(0, 300) }, { status: 502 });
  }
}
