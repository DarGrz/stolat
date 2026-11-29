import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Nieprawidłowy token zamówienia." }, { status: 404 });
  }

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order) {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }

  // Never return email, tokenHash, or internal billing secrets
  return NextResponse.json({
    id: order.id,
    occasionType: order.occasionType,
    customOccasion: order.customOccasion,
    recipientName: order.recipientName,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    allowPublicDistribution: order.allowPublicDistribution,
    amountGrosze: order.amountGrosze,
    currency: order.currency,
    createdAt: order.createdAt,
  });
}
