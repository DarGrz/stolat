const PRODUCTION_SITE_URL = "https://www.stolatci.pl";
export const FACEBOOK_CONSENT_VERSION = "facebook-full-video-2026-11-30-v1";

/**
 * Base URL used in e-mails, Stripe redirects and metadata.
 * On production never fall back to a localhost URL copied from .env.local.
 */
function resolveSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!fromEnv) return PRODUCTION_SITE_URL;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i.test(fromEnv);
  if (isLocal && process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "production") {
    console.error(`[config] NEXT_PUBLIC_SITE_URL=${fromEnv} on production — using ${PRODUCTION_SITE_URL}.`);
    return PRODUCTION_SITE_URL;
  }
  return fromEnv
    .replace(/^(https?:\/\/)stolatci\.pl(?=[:/]|$)/i, "$1www.stolatci.pl")
    .replace(/\/$/, "");
}

export const APP_CONFIG = {
  brandName: "StoLatCi.pl",
  tagline: "Nie składaj życzeń. Zaśpiewaj je!",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "spiewam@stolatci.pl",
  siteUrl: resolveSiteUrl(),
  productName: "Personalizowana piosenka z animowanym teledyskiem",
  priceGrosze: Number(process.env.NEXT_PUBLIC_PRODUCT_PRICE_GROSZE || 2999),
  /** A film with singers (lip-synced singing costs us more): the whole price, not the extra. */
  singersPriceGrosze: Number(process.env.NEXT_PUBLIC_SINGERS_PRICE_GROSZE || 3999),
  currency: "PLN" as const,
  termsVersion: "2026-12-01",
  musicProvider: process.env.MUSIC_PROVIDER || "mock",
};

/** The gifts with singers in the film (the paid extra). */
export const SINGER_MOTIFS = ["mezczyzna", "kobieta", "duet", "zespol"] as const;

/** What an order costs: more with singers. */
export function orderPriceGrosze(motif?: string): number {
  return motif && (SINGER_MOTIFS as readonly string[]).includes(motif) ? APP_CONFIG.singersPriceGrosze : APP_CONFIG.priceGrosze;
}

export function formatPricePln(grosze: number = APP_CONFIG.priceGrosze): string {
  if (grosze % 100 === 0) return `${grosze / 100} zł`;
  return `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;
}

/** Dane sprzedawcy / administratora danych (wymagane w regulaminie i polityce prywatności). */
export const LEGAL_ENTITY = {
  name: "Dariusz Grzegorczyk",
  street: "Osiedle Oświecenia 57/12",
  postalCode: "31-636",
  city: "Kraków",
  country: "Polska",
  nip: "6782978644",
  /** Fill in to show it on the site and in the terms (required by PayU). */
  regon: "366228219",
  email: "spiewam@stolatci.pl",
} as const;

export const LEGAL_ADDRESS = `${LEGAL_ENTITY.street}, ${LEGAL_ENTITY.postalCode} ${LEGAL_ENTITY.city}`;
