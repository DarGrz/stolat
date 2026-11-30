import Stripe from "stripe";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { sendOrderConfirmationEmail } from "@/services/email/email-service";
import { encryptSecret } from "@/lib/security/crypto";
import { startProduction } from "@/workflows/production/pipeline";
import type { OrderRecord } from "@/types/order";

export function getStripe(): Stripe | null {
  const secret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
  return secret ? new Stripe(secret) : null;
}

/**
 * Marks an order as paid (idempotent) and sends the contract confirmation e-mail.
 * Used by the Stripe webhook and by the post-checkout return page.
 */
export async function markOrderPaid(order: OrderRecord, rawToken?: string): Promise<OrderRecord> {
  if (order.paymentStatus === "paid") return order;

  order.paymentStatus = "paid";
  order.fulfillmentStatus = "queued";
  order.productionState = "paid";
  if (rawToken && !order.accessTokenEnc) order.accessTokenEnc = encryptSecret(rawToken);
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);

  // Start the fully automatic production right away, inside this request.
  startProduction(order.id);

  if (rawToken) {
    const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
    await sendOrderConfirmationEmail({
      to: order.email,
      recipientName: order.recipientName,
      orderUrl: `${siteUrl}/zamowienie/${rawToken}`,
      facebookConsentVersion: order.facebookConsentVersion,
    });
  }

  return order;
}

/**
 * Confirms payment directly with Stripe when the customer returns from Checkout.
 * Does not depend on the webhook arriving (e.g. local dev without `stripe listen`).
 */
export async function confirmCheckoutSession(
  order: OrderRecord,
  sessionId: string,
  rawToken: string
): Promise<OrderRecord> {
  if (order.paymentStatus === "paid") return order;
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return order;

  const stripe = getStripe();
  if (!stripe) return order;

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const belongsToOrder =
      session.metadata?.tokenHash === order.tokenHash && session.client_reference_id === order.id;
    if (belongsToOrder && session.payment_status === "paid") {
      return await markOrderPaid(order, rawToken);
    }
  } catch (err) {
    console.error("[payments] Checkout session verification failed:", err);
  }
  return order;
}
