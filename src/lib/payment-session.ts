import Stripe from "stripe";
import { signForLink } from "@/lib/security/crypto";
import { APP_CONFIG, CONCERT_EXTRA_GROSZE, singerExtraGrosze } from "@/lib/config";
import { CHECKOUT_PENDING_MAX_AGE, encodeCheckoutConfirmation, pendingCookieName } from "@/lib/checkout-confirmation";
import { orderStore } from "@/lib/orders-store";
import { createPayUOrder, payuConfig } from "@/services/payments/payu";
import { ENSEMBLES } from "@/lib/ensembles";
import type { Ensemble, OrderRecord } from "@/types/order";

const SINGERS: Record<string, string> = { mezczyzna: "przystojny mężczyzna", kobieta: "piękna kobieta", duet: "duet mężczyzna i kobieta", zespol: "zespół" };

/** The lines of the payment: the song, then each extra chosen (singers or musicians, the concert). */
export function paymentLines(order: Pick<OrderRecord, "amountGrosze" | "motif" | "concert">): Array<{ name: string; amountGrosze: number; extra?: boolean }> {
  const kind = order.motif?.kind;
  const singers = singerExtraGrosze(kind);
  const extras: Array<{ name: string; amountGrosze: number; extra: true }> = [];
  if (kind && singers > 0) {
    extras.push(kind in ENSEMBLES
      ? { name: `Dodatek: Muzycy w teledysku (${ENSEMBLES[kind as Ensemble].label.toLowerCase()})`, amountGrosze: singers, extra: true }
      : { name: `Dodatek: Wokaliści w teledysku (${SINGERS[kind]})`, amountGrosze: singers, extra: true });
  }
  if (order.concert) extras.push({ name: "Dodatek: Koncert Życzeń (piosenka na żywo na YouTube)", amountGrosze: CONCERT_EXTRA_GROSZE, extra: true });
  const total = extras.reduce((sum, line) => sum + line.amountGrosze, 0);
  if (extras.length && order.amountGrosze > total) {
    return [{ name: APP_CONFIG.productName, amountGrosze: order.amountGrosze - total }, ...extras];
  }
  return [{ name: APP_CONFIG.productName, amountGrosze: order.amountGrosze }];
}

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
      description: paymentLines(order).map((l) => l.extra ? l.name : `${l.name} dla: ${order.recipientName}`).join(" + "),
      products: paymentLines(order).map((l) => ({ name: l.extra ? l.name : `${l.name} — ${order.recipientName}`, unitPrice: l.amountGrosze })),
      email: order.email,
      customerIp: customerIp === "unknown" ? "127.0.0.1" : customerIp,
      notifyUrl: `${site}/api/payments/payu/notify`,
      // Signed: the return works without our cookie too (the payment may end in another browser,
      // e.g. after ordering in the Facebook or Instagram app and confirming BLIK in the bank's).
      continueUrl: `${site}/api/payments/payu/return?o=${order.id}&s=${signForLink("payu-return", order.id)}`,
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
    line_items: paymentLines(order).map((line) => ({
      price_data: {
        currency: "pln",
        unit_amount: line.amountGrosze,
        ...(productId && !line.extra
          ? { product: productId }
          : { product_data: { name: line.extra ? line.name : `${line.name} — ${order.recipientName}` } }),
      },
      quantity: 1,
      ...(taxRateId ? { tax_rates: [taxRateId] } : {}),
    })),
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
