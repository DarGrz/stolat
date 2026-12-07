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
    /** Meta Pixel Purchase, only with marketing consent; a blocked or slow Pixel never stops the rest. */
    async function sendMetaPurchase() {
      if (!readConsent()?.marketing) return;
      try {
        const pixel = await Promise.race([
          loadMetaPixel(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Pixel Meta nie załadował się w 3 s.")), 3000)),
        ]);
        if (active && readConsent()?.marketing) {
          pixel("trackSingle", META_PIXEL_ID, "Purchase", { value: amountGrosze / 100, currency: "PLN" }, { eventID: eventId });
        }
      } catch (error) {
        console.error("[meta] Pixel nie wysłał zakupu:", error);
      }
    }
    async function finish() {
      try {
        // Claimed once per order, whatever the consent: a reload never counts the purchase twice.
        const response = await fetch(`/api/checkout/purchase-event?e=${eventId}`, { method: "POST", signal: AbortSignal.timeout(3000) });
        if (!response.ok) throw new Error(`Pomiar zakupu HTTP ${response.status}`);
        const result: { claimed: boolean } = await response.json();
        if (result.claimed && active) {
          // Google Tag Manager first and on its own (Google Ads conversion and GA4): it never waits
          // for the Meta Pixel. Without consent Consent Mode keeps it a cookieless ping, which
          // Google uses to model conversions.
          window.dataLayer = window.dataLayer || [];
          window.dataLayer.push({ ecommerce: null });
          window.dataLayer.push({
            event: "purchase",
            ecommerce: { transaction_id: eventId, value: amountGrosze / 100, currency: "PLN" },
          });
          // Both tags need a moment to send before the page is left (leaving sooner lost purchases).
          await Promise.all([sendMetaPurchase(), new Promise((resolve) => setTimeout(resolve, 2500))]);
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
