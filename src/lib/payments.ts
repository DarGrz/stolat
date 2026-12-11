import Stripe from "stripe";
import { after } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { sendAdminPurchaseEmail, sendOrderConfirmationEmail } from "@/services/email/email-service";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { capturePayUOrder, payuConfig, retrievePayUOrder, type PayUOrder } from "@/services/payments/payu";
import { startProduction } from "@/workflows/production/pipeline";
import { sendMetaPurchase } from "@/services/meta/conversions-api";
import { recordPaymentMarket, type PaymentRef } from "@/lib/market/store";
import type { OrderRecord } from "@/types/order";

export function getStripe(): Stripe | null {
  const secret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
  return secret ? new Stripe(secret) : null;
}

/**
 * Marks an order as paid (idempotent) and sends the contract confirmation e-mail.
 * Used by the Stripe webhook and by the post-checkout return page.
 */
export async function markOrderPaid(order: OrderRecord, rawToken?: string, payment?: PaymentRef): Promise<OrderRecord> {
  if (order.paymentStatus === "paid") return order;

  order.paymentStatus = "paid";
  order.fulfillmentStatus = "queued";
  // The song made before payment (song preview) is the film's song: production goes on from
  // after the music step, so the customer gets exactly what they heard.
  order.productionState = order.musicJob?.providerJobId ? "lyrics_ready" : "paid";
  if (rawToken && !order.accessTokenEnc) order.accessTokenEnc = encryptSecret(rawToken);
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);

  // Start the fully automatic production right away, inside this request.
  startProduction(order.id);
  // The purchase for the Meta ad, from the server (the browser event often gets lost).
  await sendMetaPurchase(order);

  if (rawToken) {
    const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
    await sendOrderConfirmationEmail({
      to: order.email,
      recipientName: order.recipientName,
      orderUrl: `${siteUrl}/zamowienie/${rawToken}`,
      amountGrosze: order.amountGrosze,
      facebookConsentVersion: order.facebookConsentVersion,
    });
  }

  // Note for the shop owner (best effort: never blocks the customer's confirmation).
  const occasion = order.occasionType === "custom" ? order.customOccasion || "bez okazji" : order.occasionType;
  const notice = await sendAdminPurchaseEmail({
    recipientName: order.recipientName,
    occasion,
    amountGrosze: order.amountGrosze,
    customerEmail: order.email,
    publicConsent: order.allowPublicDistribution,
    wantsInvoice: order.wantsInvoice,
    orderId: order.id,
  }).catch((err: unknown) => ({ sent: false, error: err instanceof Error ? err.message : String(err) }));
  if (!notice.sent) console.error("[payments] admin purchase notice not sent:", order.id, notice.error);

  // Country of the customer from the payment, and VAT if a mode is on: best effort, only the
  // market columns (never throws, never changes the payment above). After the response, so the
  // customer's redirect never waits for it; outside a request (scripts, tests) right away.
  try {
    after(() => recordPaymentMarket(order, payment));
  } catch {
    await recordPaymentMarket(order, payment);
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
      return await markOrderPaid(order, rawToken, { provider: "stripe", sessionId });
    }
  } catch (err) {
    console.error("[payments] Checkout session verification failed:", err);
  }
  return order;
}

/** A PayU payment that really pays for this order: our order id, our amount, PLN, our point of sale. */
export function payuPaysFor(order: OrderRecord, payment: PayUOrder, posId: string): boolean {
  // A repeated payment (reminder link) uses "<order id>.<suffix>".
  return (payment.extOrderId === order.id || Boolean(payment.extOrderId?.startsWith(`${order.id}.`)))
    && (!payment.merchantPosId || payment.merchantPosId === posId)
    && Number(payment.totalAmount) === order.amountGrosze
    && payment.currencyCode === "PLN";
}

/**
 * Marks an order paid when PayU reports its payment COMPLETED (asked directly, so it works
 * without the notification, e.g. on return from PayU or locally).
 */
export async function confirmPayUPayment(order: OrderRecord, payment?: PayUOrder): Promise<OrderRecord> {
  if (order.paymentStatus === "paid") return order;
  const cfg = payuConfig();
  const payuOrderId = payment?.orderId ?? order.jobIds?.payu;
  if (!cfg || !payuOrderId) return order;
  let current = await retrievePayUOrder(cfg, payuOrderId);
  if (!current || !payuPaysFor(order, current, cfg.posId)) return order;
  // Automatic receipt switched off in PayU: receive the paid money ourselves.
  if (current.status === "WAITING_FOR_CONFIRMATION") {
    await capturePayUOrder(cfg, current.orderId);
    current = await retrievePayUOrder(cfg, payuOrderId);
  }
  if (current?.status !== "COMPLETED") return order;
  const rawToken = order.accessTokenEnc ? decryptSecret(order.accessTokenEnc) : undefined;
  return markOrderPaid(order, rawToken, { provider: "payu", payuOrderId: current.orderId, payment: payment?.payMethod ? payment : current });
}
