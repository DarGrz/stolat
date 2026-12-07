import { getStripe } from "@/lib/payments";
import { embeddedStripeKey, payuAlongside } from "@/lib/payment-session";

/** Our names of Stripe's payment methods, in the order we list them. Wallets come last, together. */
const STRIPE_NAMES: Array<[string, string]> = [
  ["blik", "BLIK"],
  ["card", "karta"],
  ["p24", "Przelewy24"],
  ["revolut_pay", "Revolut Pay"],
  ["klarna", "Klarna"],
  ["paypal", "PayPal"],
];
const WALLETS: Array<[string, string]> = [["google_pay", "Google Pay"], ["apple_pay", "Apple Pay"]];
const PAYU_LABEL = "BLIK, szybki przelew, karta, Google Pay lub Apple Pay.";
const STRIPE_FALLBACK = new Set(["blik", "card", "google_pay", "apple_pay"]);
const CACHE_MS = 60 * 60 * 1000;
let cached: { enabled: Set<string>; at: number } | null = null;

/** "A, B, C lub D." */
export function listLabel(names: string[]): string {
  if (!names.length) return "";
  const text = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} lub ${names.at(-1)}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/**
 * The methods switched on in Stripe's default payment method configuration, as one line.
 * `onlineTransfer`: PayU next to Stripe adds bank transfers, right after the card.
 */
export function stripeMethodsLabel(enabled: Set<string>, onlineTransfer = false): string {
  let names = [...STRIPE_NAMES, ...WALLETS].filter(([id]) => enabled.has(id)).map(([, name]) => name);
  if (!names.length) names = [...STRIPE_NAMES, ...WALLETS].filter(([id]) => STRIPE_FALLBACK.has(id)).map(([, name]) => name);
  if (onlineTransfer) {
    const at = names.indexOf("karta");
    names.splice(at >= 0 ? at + 1 : Math.min(1, names.length), 0, "przelew online");
  }
  return listLabel(names);
}

/**
 * The line under the pay button: what the customer can pay with. With the Stripe panel on the
 * order page it follows the methods switched on in Stripe (read once an hour), with PayU's
 * online transfer when PayU stands next to Stripe; otherwise PayU's.
 */
export async function paymentMethodsLabel(): Promise<string> {
  if (!embeddedStripeKey()) return PAYU_LABEL;
  const onlineTransfer = payuAlongside();
  if (cached && Date.now() - cached.at < CACHE_MS) return stripeMethodsLabel(cached.enabled, onlineTransfer);
  let enabled = STRIPE_FALLBACK;
  try {
    const stripe = getStripe();
    const configs = stripe ? await stripe.paymentMethodConfigurations.list({ limit: 20 }) : null;
    const config = configs?.data.find((c) => c.is_default && c.active) ?? configs?.data.find((c) => c.active);
    if (config) {
      enabled = new Set(Object.entries(config)
        .filter(([, v]) => v && typeof v === "object" && "display_preference" in v
          && (v as { available?: boolean }).available && (v as { display_preference?: { value?: string } }).display_preference?.value === "on")
        .map(([k]) => k));
    }
  } catch (error) {
    console.error("[payment-methods] Stripe configuration not read:", error);
  }
  cached = { enabled, at: Date.now() };
  return stripeMethodsLabel(enabled, onlineTransfer);
}
