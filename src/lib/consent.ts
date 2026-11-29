/**
 * Cookie consent state + Google Consent Mode v2 bridge (client-side only).
 */
export const CONSENT_STORAGE_KEY = "slc_consent_v2";
export const CONSENT_OPEN_EVENT = "slc:open-consent";
export const CONSENT_CHANGED_EVENT = "slc:consent-changed";

export type ConsentState = {
  version: 2;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
};

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

export function readConsent(): ConsentState | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentState>;
    if (parsed.version !== 2) return null;
    return {
      version: 2,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      updatedAt: String(parsed.updatedAt || ""),
    };
  } catch {
    return null;
  }
}

export function toGoogleConsent(state: Pick<ConsentState, "analytics" | "marketing">) {
  const ads = state.marketing ? "granted" : "denied";
  return {
    analytics_storage: state.analytics ? "granted" : "denied",
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
  };
}

export function saveConsent(choice: Pick<ConsentState, "analytics" | "marketing">): ConsentState {
  const state: ConsentState = { version: 2, ...choice, updatedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable (private mode) — consent applies to this page view only
  }
  window.gtag?.("consent", "update", toGoogleConsent(state));
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: state }));
  return state;
}

export function openConsentSettings(): void {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

/**
 * Inline script run before any tag loads: sets Consent Mode v2 defaults to "denied"
 * and restores a previously saved choice.
 */
export const CONSENT_DEFAULT_SCRIPT = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  functionality_storage: 'granted',
  security_storage: 'granted',
  wait_for_update: 500
});
gtag('set', 'ads_data_redaction', true);
try {
  var s = JSON.parse(localStorage.getItem('${CONSENT_STORAGE_KEY}') || 'null');
  if (s && s.version === 2) {
    var ads = s.marketing ? 'granted' : 'denied';
    gtag('consent', 'update', {
      analytics_storage: s.analytics ? 'granted' : 'denied',
      ad_storage: ads, ad_user_data: ads, ad_personalization: ads
    });
  }
} catch (e) {}
`;
