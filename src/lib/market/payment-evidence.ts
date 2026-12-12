/**
 * Country evidence from a completed payment: the card's issuing country, the billing address
 * country, the country of the bank account or wallet, the operator and the method.
 * Read after the order is already marked paid; it never changes the payment itself.
 * Card numbers, names and addresses are never read into our data — only country codes.
 */
import type Stripe from "stripe";
import { normalizeCountry } from "./country";
import type { PayUOrder, PayUTransaction } from "@/services/payments/payu";

export interface PaymentEvidence {
  provider: "stripe" | "payu";
  /** "card", "card/google_pay", "blik", "p24", "revolut_pay", "payu/PBL"… */
  method?: string;
  cardCountry?: string | null;
  billingCountry?: string | null;
  /** Bank account or wallet country, only where the method tells it for sure (BLIK, Przelewy24: PL). */
  paymentCountry?: string | null;
  /** The payer's e-mail from the payment (card, Google/Apple Pay), to spot a mistyped order e-mail. */
  payerEmail?: string | null;
}

/** Methods that only work with a Polish bank account. */
const POLISH_ONLY = new Set(["blik", "p24"]);

/** Evidence from a Stripe charge (and the Checkout session's customer address, if known). */
export function stripeEvidence(charge: Pick<Stripe.Charge, "payment_method_details" | "billing_details"> | null | undefined, sessionCountry?: string | null, sessionEmail?: string | null): PaymentEvidence {
  const details = charge?.payment_method_details;
  const type = details?.type;
  const wallet = details?.card?.wallet?.type;
  return {
    provider: "stripe",
    method: type ? (wallet ? `${type}/${wallet}` : type) : undefined,
    cardCountry: normalizeCountry(details?.card?.country),
    billingCountry: normalizeCountry(charge?.billing_details?.address?.country) ?? normalizeCountry(sessionCountry),
    paymentCountry: type && POLISH_ONLY.has(type) ? "PL" : null,
    payerEmail: charge?.billing_details?.email?.trim() || sessionEmail?.trim() || undefined,
  };
}

/** Evidence from a PayU order and its transactions (method, card BIN country). */
export function payuEvidence(order: Pick<PayUOrder, "payMethod"> | null | undefined, transactions: PayUTransaction[]): PaymentEvidence {
  const tx = transactions.find((t) => t.payMethod?.value) ?? transactions[0];
  const value = tx?.payMethod?.value?.toLowerCase();
  const type = order?.payMethod?.type;
  return {
    provider: "payu",
    method: value ? `payu/${value === "c" ? "card" : value}` : type ? `payu/${type}` : "payu",
    cardCountry: normalizeCountry(tx?.card?.cardData?.cardBinCountry),
    billingCountry: null,
    paymentCountry: value === "blik" ? "PL" : null,
  };
}

/** Reads the charge of a paid Checkout session from Stripe (null when Stripe does not answer). */
export async function fetchStripeEvidence(stripe: Stripe, sessionId: string): Promise<PaymentEvidence | null> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.latest_charge"] });
  const intent = session.payment_intent;
  const charge = intent && typeof intent === "object" && intent.latest_charge && typeof intent.latest_charge === "object"
    ? intent.latest_charge : null;
  return stripeEvidence(charge, session.customer_details?.address?.country, session.customer_details?.email);
}
