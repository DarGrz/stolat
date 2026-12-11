const PRODUCTION_SITE_URL = "https://www.stolatci.pl";
/**
 * The consent to public publication given with the order (stored with the order).
 * v1 (until 2026-12-07): YouTube, Facebook, fragments on YouTube, Instagram and Facebook.
 * v2: as v1, plus fragments on TikTok (published through Post for Me); part of accepting the terms.
 * v3 (from 2026-12-08): the same places, but a separate, optional tick ("Chcę, żeby mój teledysk był
 *    udostępniony w mediach społecznościowych"); without it the film is private (files only).
 * v4 (from 2026-12-11): the same places, a shorter tick ("Zaznacz, jeśli chcesz, żeby życzenia pojawiły się
 *    na naszym YouTube i Facebooku (fragmenty także na Instagramie i TikToku).").
 */
const SOCIAL_OPTIN_V3 = "social-optin-2026-12-08-v3";
export const FACEBOOK_CONSENT_VERSION = "social-optin-2026-12-11-v4";
const TIKTOK_V2 = "social-tiktok-2026-12-07-v2";
/** Consent versions that allow the film on YouTube and Facebook and fragments on Instagram and Facebook. */
export const PUBLIC_CONSENT_VERSIONS: readonly string[] = ["facebook-full-video-2026-11-30-v1", TIKTOK_V2, SOCIAL_OPTIN_V3, FACEBOOK_CONSENT_VERSION];
/** Consent versions that also allow fragments on TikTok (older orders never go there). */
export const TIKTOK_CONSENT_VERSIONS: readonly string[] = [TIKTOK_V2, SOCIAL_OPTIN_V3, FACEBOOK_CONSENT_VERSION];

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
  priceGrosze: Number(process.env.NEXT_PUBLIC_PRODUCT_PRICE_GROSZE || 9900),
  currency: "PLN" as const,
  termsVersion: "2026-12-09",
  musicProvider: process.env.MUSIC_PROVIDER || "mock",
};

/** Extras for the characters in the film. Since the 99 zł price (terms 2026-12-06) every singer and
 *  musician is included; the table stays so a character can be priced again. */
export const SINGER_EXTRA_GROSZE = {
  mezczyzna: 0, kobieta: 0, duet: 0, zespol: 0,
  orkiestra_deta: 0, orkiestra_gornicza: 0, gorale: 0, folk: 0, akordeon: 0, kot: 0, lata80: 0, lata60: 0,
  // Christmas characters (December only).
  mikolaj: 0, trzej_krolowie: 0,
} as const;
export const SINGER_MOTIFS = Object.keys(SINGER_EXTRA_GROSZE) as Array<keyof typeof SINGER_EXTRA_GROSZE>;

/** The extra for the singers of this gift (0 without singers). */
export function singerExtraGrosze(motif?: string): number {
  return motif && motif in SINGER_EXTRA_GROSZE ? SINGER_EXTRA_GROSZE[motif as keyof typeof SINGER_EXTRA_GROSZE] : 0;
}

/** December in Warsaw: the Christmas motifs (tree, Santa Claus) are offered in the form. */
export function isChristmasSeason(now = new Date()): boolean {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", month: "numeric" }).format(now) === "12";
}

/** "Koncert Życzeń": the song also plays on our YouTube live stream. */
export const CONCERT_EXTRA_GROSZE = 2999;

/** "Karta ze zdjęcia": the recipient's face from the customer's photo on the card and in the film. */
export const PHOTO_EXTRA_GROSZE = 1999;

/** What an order costs: the song, plus the singers, the concert and the photo card when chosen. */
export function orderPriceGrosze(motif?: string, concert = false, photo = false): number {
  return APP_CONFIG.priceGrosze + singerExtraGrosze(motif) + (concert ? CONCERT_EXTRA_GROSZE : 0) + (photo ? PHOTO_EXTRA_GROSZE : 0);
}

/** "39,99 zł", with a no-break space: the price never splits between two lines. */
export function formatPricePln(grosze: number = APP_CONFIG.priceGrosze): string {
  if (grosze % 100 === 0) return `${grosze / 100}\u00a0zł`;
  return `${(grosze / 100).toFixed(2).replace(".", ",")}\u00a0zł`;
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

/**
 * The customer's own card before payment (no photo). Off since 2026-12-11 evening: the order page shows
 * the demo clip of the chosen mood, as before; production draws the card after payment.
 */
export const OWN_CARD_BEFORE_PAYMENT = false;
