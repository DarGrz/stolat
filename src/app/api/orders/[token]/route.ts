import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { kickProduction } from "@/workflows/production/pipeline";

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

  // Watchdog: while the customer watches the page, nudge a production that has not
  // moved for a while (e.g. music finished but the Kie callback never arrived).
  const finalStates = ["completed", "failed", "cancelled", "consent_required"];
  const idleMs = Date.now() - new Date(order.updatedAt).getTime();
  if (
    order.paymentStatus === "paid" &&
    !finalStates.includes(order.productionState ?? "") &&
    idleMs > 45_000
  ) {
    await kickProduction(order.id);
  }

  // Never return email, tokenHash, or internal billing secrets
  return NextResponse.json({
    productionState: order.productionState,
    id: order.id,
    occasionType: order.occasionType,
    customOccasion: order.customOccasion,
    recipientName: order.recipientName,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    // The first 30 s of the song (made before payment) are ready: the page shows them.
    previewReady: Boolean(order.assets?.audioPreview),
    // No clip will come (over the per-IP limit, or it failed 3 times): the page shows the offer at once.
    previewSkipped: Boolean(order.songPreview?.skipped) || (order.songPreview?.attempts ?? 0) >= 3,
    // "Karta ze zdjęcia": the card with the recipient's face is ready (the page shows it).
    photoCardReady: Boolean(order.assets?.photoCard || order.assets?.previewCard),
    allowPublicDistribution: order.allowPublicDistribution,
    amountGrosze: order.amountGrosze,
    currency: order.currency,
    createdAt: order.createdAt,
  });
}
