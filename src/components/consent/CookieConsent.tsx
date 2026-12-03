"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { MetaPixel } from "@/components/consent/MetaPixel";
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_OPEN_EVENT,
  CONSENT_STORAGE_KEY,
  readConsent,
  saveConsent,
  type ConsentState,
} from "@/lib/consent";

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;
// Google Tag Manager container (public id; Vercel can override it).
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || "GTM-TK9BJB5X";
const decisionClass = "rounded-full bg-gradient-to-b from-[#923047] to-[#66102a] px-4 py-2 text-xs font-bold text-[#fff9f3] hover:brightness-110 transition";

function Toggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[#781932]" : "bg-[#947f77]"
      } ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[18px]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getSnapshot(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function CookieConsent() {
  const isHome = usePathname() === "/";
  // undefined on the server / before hydration → render nothing (no hydration mismatch)
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  const consent = useMemo<ConsentState | null>(
    () => (raw === undefined ? null : readConsent()),
    [raw]
  );

  const [dismissed, setDismissed] = useState(false);
  const [reopened, setReopened] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const reopen = () => {
      const current = readConsent();
      setAnalytics(current?.analytics ?? false);
      setMarketing(current?.marketing ?? false);
      setShowSettings(true);
      setReopened(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  const decide = useCallback((choice: { analytics: boolean; marketing: boolean }) => {
    saveConsent(choice);
    setDismissed(true);
    setReopened(false);
    setShowSettings(false);
  }, []);

  const mounted = raw !== undefined;
  const open = reopened || (!consent && !dismissed);
  const tagsAllowed = Boolean(consent && (consent.analytics || consent.marketing));

  return (
    <>
      <MetaPixel allowed={Boolean(consent?.marketing)} />
      {tagsAllowed && GTM_ID && (
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
      )}
      {tagsAllowed && GA4_ID && !GTM_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} strategy="afterInteractive" />
          <Script id="ga4-config" strategy="afterInteractive">
            {`gtag('js', new Date()); gtag('config', '${GA4_ID}', { anonymize_ip: true });`}
          </Script>
        </>
      )}

      {mounted && open && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Ustawienia plików cookies"
          className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4 pointer-events-none"
        >
          <div className="pointer-events-auto mx-auto max-w-3xl rounded-2xl border border-[#dfc6b3] bg-[#fff9f3] px-4 py-3.5 sm:px-5 text-[#66102a] shadow-[0_6px_26px_#5721232b]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <p className="flex-1 text-xs sm:text-[13px] leading-relaxed text-[#503b3c]">
                {isHome
                  ? "Używamy cookies, żeby strona działała. Za Twoją zgodą mierzymy też ruch i skuteczność reklam."
                  : "Używamy cookies, żeby strona działała i — za Twoją zgodą — żeby mierzyć ruch i skuteczność reklam."}{" "}
                <Link href="/polityka-prywatnosci#cookies" className="underline text-[#66102a] hover:text-[#873b22]">
                  Więcej
                </Link>
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings((v) => !v)}
                  className="px-2 py-2 text-xs font-semibold underline-offset-2 hover:underline"
                  aria-expanded={showSettings}
                >
                  Ustawienia
                </button>
                <button
                  type="button"
                  onClick={() => decide({ analytics: false, marketing: false })}
                  className={decisionClass}
                >
                  Odrzuć
                </button>
                <button
                  type="button"
                  onClick={() => decide({ analytics: true, marketing: true })}
                  className={decisionClass}
                >
                  Akceptuję
                </button>
              </div>
            </div>

            {showSettings && (
              <div className="mt-3 border-t border-[#e8d4c6] pt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold">Niezbędne</p>
                    <p className="text-[11px] text-[#645052]">Działanie strony, płatności i bezpieczeństwo. Zawsze aktywne.</p>
                  </div>
                  <Toggle checked disabled label="Niezbędne cookies" />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold">Analityczne</p>
                    <p className="text-[11px] text-[#645052]">Anonimowe statystyki odwiedzin (np. Google Analytics).</p>
                  </div>
                  <Toggle checked={analytics} onChange={setAnalytics} label="Analityczne cookies" />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold">Marketingowe</p>
                    <p className="text-[11px] text-[#645052]">Pomiar i personalizacja reklam (Google, Meta).</p>
                  </div>
                  <Toggle checked={marketing} onChange={setMarketing} label="Marketingowe cookies" />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => decide({ analytics, marketing })}
                    className={decisionClass}
                  >
                    Zapisz wybór
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
