import Image from "next/image";
import { embeddedStripeKey, payuAlongside } from "@/lib/payment-session";
import { paymentMethodsLabel } from "@/lib/payment-methods";

/**
 * Above the footer: how customers pay. With Stripe's panel on the order page (STRIPE_EMBEDDED)
 * the methods switched on in Stripe; otherwise PayU's official strip.
 */
export async function PaymentStrip() {
  if (!embeddedStripeKey()) {
    // Official PayU strip of accepted payment methods (poland.payu.com, "Pliki do pobrania").
    return <Image className="payment-strip" src="/images/payments/payu-metody-platnosci.png" width={1600} height={378} sizes="(max-width: 800px) 92vw, 760px" alt="Płatności obsługuje PayU: Visa, Mastercard, BLIK, Google Pay i szybkie przelewy z banków" />;
  }
  const methods = (await paymentMethodsLabel()).replace(/\.$/, "").split(/, | lub /);
  // PayU next to Stripe: its online transfer is on the list already (paymentMethodsLabel).
  const payu = payuAlongside();
  return (
    <div className="payment-methods" aria-label="Metody płatności">
      <ul>{methods.map((m) => <li key={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</li>)}</ul>
      <p>Bezpieczne płatności obsługuje <strong>Stripe</strong>{payu && <> i <strong>PayU</strong></>}</p>
    </div>
  );
}
