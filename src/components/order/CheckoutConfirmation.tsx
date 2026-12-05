"use client";

import { useEffect } from "react";
import { readConsent } from "@/lib/consent";
import { META_PIXEL_ID, loadMetaPixel } from "@/lib/meta-pixel";

export function CheckoutConfirmation({ eventId, amountGrosze }: { eventId: string; amountGrosze: number }) {
  useEffect(() => {
    let active = true;
    const continueUrl = `/api/checkout/continue?e=${eventId}`;
    const fallback = window.setTimeout(() => {
      if (active) {
        active = false;
        console.error("[meta] Pomiar zakupu przekroczył limit czasu.");
        // A full navigation unloads the Pixel before opening the private order page.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(continueUrl);
      }
    }, 7000);
    async function finish() {
      try {
        if (readConsent()?.marketing) {
          const pixel = await loadMetaPixel();
          if (active && readConsent()?.marketing) {
            const response = await fetch(`/api/checkout/purchase-event?e=${eventId}`, { method: "POST", signal: AbortSignal.timeout(3000) });
            if (!response.ok) throw new Error(`Pomiar zakupu HTTP ${response.status}`);
            const result: { claimed: boolean } = await response.json();
            if (result.claimed && active) {
              // Meta Pixel only with marketing consent.
              if (readConsent()?.marketing) {
                pixel("trackSingle", META_PIXEL_ID, "Purchase", {
                  value: amountGrosze / 100,
                  currency: "PLN",
                }, { eventID: eventId });
              }
              // Google Tag Manager: the same single purchase, for Google Ads (PMax) and GA4. Without
              // consent Consent Mode keeps it a cookieless ping, which Google uses to model conversions.
              window.dataLayer?.push({ ecommerce: null });
              window.dataLayer?.push({
                event: "purchase",
                ecommerce: { transaction_id: eventId, value: amountGrosze / 100, currency: "PLN" },
              });
              // The Pixel still loads its configuration before it sends: leaving the page sooner lost every Purchase.
              await new Promise((resolve) => setTimeout(resolve, 2500));
            }
          }
        }
      } catch (error) {
        console.error("[meta] Nie udało się zmierzyć zakupu:", error);
      } finally {
        if (active) {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(continueUrl);
        }
      }
    }
    void finish();
    return () => { active = false; window.clearTimeout(fallback); };
  }, [amountGrosze, eventId]);

  return (
    <div className="mx-auto max-w-xl p-8 text-center">
      <h1 className="text-2xl font-bold">Dziękujemy za zamówienie!</h1>
      <p className="mt-4">Za chwilę pokażemy stronę realizacji.</p>
      <a className="mt-4 inline-block underline" href={`/api/checkout/continue?e=${eventId}`}>Przejdź do zamówienia</a>
    </div>
  );
}
