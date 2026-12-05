"use client";

import { useMemo, useState } from "react";
import { loadStripe, type Appearance } from "@stripe/stripe-js";
import { CheckoutElementsProvider, PaymentElement, useCheckoutElements } from "@stripe/react-stripe-js/checkout";

/** Stripe's fields in our colours and font, with no frame of their own. */
const APPEARANCE: Appearance = {
  theme: "stripe",
  variables: {
    colorPrimary: "#66102a",
    // The same cream as the order summary above.
    colorBackground: "#fcf6f0",
    colorText: "#38282a",
    colorTextSecondary: "#6a5459",
    colorDanger: "#b3261e",
    fontFamily: "'Plus Jakarta Sans', Arial, sans-serif",
    fontSizeBase: "16px",
    borderRadius: "12px",
    spacingUnit: "4px",
  },
  rules: {
    ".AccordionItem": { borderColor: "#e8d4c6", boxShadow: "none" },
    ".Input": { borderColor: "#e8d4c6", boxShadow: "none", backgroundColor: "#fffdfa" },
    ".Input:focus": { borderColor: "#b66a19", boxShadow: "0 0 0 2px #b66a1933" },
    ".Label": { fontWeight: "600" },
  },
};

/**
 * Stripe's payment fields inside our order page (BLIK, card, Google Pay… as switched on in
 * Stripe) with our own pay button. After the payment the customer lands back on the order page.
 */
export function StripeEmbeddedPayment({ publishableKey, token, payLabel, onError }: {
  publishableKey: string;
  token: string;
  payLabel: string;
  onError: (message: string) => void;
}) {
  const stripePromise = useMemo(() => loadStripe(publishableKey, { locale: "pl" }), [publishableKey]);
  const clientSecret = useMemo(() => fetch("/api/checkout/embedded", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ t: token }),
  }).then(async (res) => {
    const data = (await res.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
    if (!res.ok || !data.clientSecret) {
      const message = data.error ?? "Nie udało się otworzyć płatności. Spróbuj ponownie.";
      onError(message);
      throw new Error(message);
    }
    return data.clientSecret;
  }), [token, onError]);

  return (
    <div id="platnosc" className="scroll-mt-4">
      <CheckoutElementsProvider stripe={stripePromise} options={{
        clientSecret,
        elementsOptions: {
          appearance: APPEARANCE,
          fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" }],
        },
      }}>
        <PaymentForm payLabel={payLabel} />
      </CheckoutElementsProvider>
    </div>
  );
}

function PaymentForm({ payLabel }: { payLabel: string }) {
  const state = useCheckoutElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.type === "loading") {
    return <p className="py-6 text-center text-sm text-[#6a5459]">Ładujemy płatność…</p>;
  }
  if (state.type === "error") {
    return <p role="alert" className="rounded-xl border border-[#e8b4b4] bg-[#fff1f1] p-3 text-sm text-[#8a1c1c]">{state.error.message}</p>;
  }
  const { checkout } = state;

  const pay = async () => {
    setBusy(true);
    setError(null);
    // On success Stripe sends the customer to the order page (return_url of the session).
    const result = await checkout.confirm();
    if (result.type === "error") {
      setError(result.error.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PaymentElement options={{ layout: { type: "accordion", defaultCollapsed: true, radios: "always", spacedAccordionItems: false }, paymentMethodOrder: ["blik", "apple_pay", "google_pay", "card", "revolut_pay"] }} />
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
      <button type="button" onClick={pay} disabled={busy || !checkout.canConfirm}
        className="flex w-full items-center justify-center rounded-full bg-[#66102a] px-6 py-4 text-center text-base font-bold leading-tight text-[#fffaf3] shadow-md hover:bg-[#7d1734] disabled:cursor-not-allowed disabled:opacity-60 sm:text-lg">
        {busy ? "Przetwarzamy płatność…" : payLabel}
      </button>
      <p className="text-center text-xs text-[#6a5459]">Płatność obsługuje Stripe. Dane karty nie trafiają do nas.</p>
    </div>
  );
}
