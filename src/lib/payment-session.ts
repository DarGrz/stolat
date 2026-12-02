import Stripe from "stripe";
import { APP_CONFIG } from "@/lib/config";
import { CHECKOUT_PENDING_MAX_AGE, encodeCheckoutConfirmation, pendingCookieName } from "@/lib/checkout-confirmation";
import { orderStore } from "@/lib/orders-store";
import { createPayUOrder, payuConfig } from "@/services/payments/payu";
import type { OrderRecord } from "@/types/order";

export interface PaymentSession {
  checkoutUrl: string;
  mode: string;
  /** Cookie that lets the return page confirm the payment in this browser. */
  cookie?: { name: string; value: string; maxAge: number };
}

/**
 * Opens a payment page for an order: PayU when PAYMENT_PROVIDER=payu, otherwise Stripe.
 * Used by the order form and by the "finish your order" link of the payment reminder;
 * `retry` makes PayU's order id unique for a second payment of the same order.
 */
export async function createPaymentSession(order: OrderRecord, rawToken: string, customerIp: string, retry = false): Promise<PaymentSession> {
  const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const pendingValue = () => encodeCheckoutConfirmation({
    orderId: order.id,
    orderToken: rawToken,
    amountGrosze: order.amountGrosze,
    currency: "PLN",
    expiresAt: Date.now() + CHECKOUT_PENDING_MAX_AGE * 1000,
  });

  const payu = process.env.PAYMENT_PROVIDER === "payu" ? payuConfig() : null;
  if (payu) {
    const payment = await createPayUOrder(payu, {
      // PayU needs a new id for every payment attempt; the part before "." is our order id.
      extOrderId: retry ? `${order.id}.${Date.now().toString(36)}` : order.id,
      totalAmount: order.amountGrosze,
      description: `${APP_CONFIG.productName} dla: ${order.recipientName}`,
      productName: `${APP_CONFIG.productName} — ${order.recipientName}`,
      email: order.email,
      customerIp: customerIp === "unknown" ? "127.0.0.1" : customerIp,
      notifyUrl: `${site}/api/payments/payu/notify`,
      continueUrl: `${site}/api/payments/payu/return?o=${order.id}`,
    });
    order.jobIds = { ...order.jobIds, payu: payment.orderId };
    await orderStore.saveAsync(order);
    return {
      checkoutUrl: payment.redirectUri,
      mode: payu.sandbox ? "payu_sandbox" : "payu",
      cookie: { name: pendingCookieName(`payu:${order.id}`), value: pendingValue(), maxAge: CHECKOUT_PENDING_MAX_AGE },
    };
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
  if (!stripeSecret || process.env.PAYMENTS_ENABLED !== "true") {
    return { checkoutUrl: `/zamowienie/${rawToken}`, mode: stripeSecret ? "stripe_configured_awaiting_enable" : "sandbox_preview" };
  }
  const productId = process.env.NEXT_STRIPE_PRODUCT_PIOSENKA;
  const taxRateId = process.env.NEXT_STRIPE_TAX_RATE;
  const session = await new Stripe(stripeSecret).checkout.sessions.create({
    mode: "payment",
    // Always Polish, whatever the customer's browser language.
    locale: "pl",
    customer_email: order.email,
    client_reference_id: order.id,
    line_items: [
      {
        price_data: {
          currency: "pln",
          unit_amount: order.amountGrosze,
          ...(productId
            ? { product: productId }
            : { product_data: { name: `${APP_CONFIG.productName} — ${order.recipientName}` } }),
        },
        quantity: 1,
        ...(taxRateId ? { tax_rates: [taxRateId] } : {}),
      },
    ],
    metadata: { orderId: order.id, tokenHash: order.tokenHash, rawToken },
    success_url: `${site}/zamowienie/${rawToken}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/#zamow?cancelled=1`,
  });
  return {
    checkoutUrl: session.url || `/zamowienie/${rawToken}`,
    mode: "stripe_live_checkout",
    cookie: { name: pendingCookieName(session.id), value: pendingValue(), maxAge: CHECKOUT_PENDING_MAX_AGE },
  };
}

export function pendingCookieOptions(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}
