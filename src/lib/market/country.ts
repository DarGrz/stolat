/**
 * Countries and markets of orders and visits (pure functions, no database).
 *
 * The customer's country is evidence, not a fact: an IP address in Germany, a Polish card or
 * BLIK (a Pole living in Germany pays with a Polish bank), a billing address. Unknown stays
 * null, never "PL" by default. The customer's country is also not the VAT country (see vat.ts).
 */

/** EU member states (ISO 3166-1 alpha-2; Greece is GR in geolocation, EL only in VAT numbers). */
export const EU_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

/** The market filter of the admin panel. */
export const MARKETS = ["all", "PL", "DE", "EU", "NON_EU", "UNKNOWN"] as const;
export type Market = (typeof MARKETS)[number];
export type MarketBucket = Exclude<Market, "all">;

export const MARKET_LABELS: Record<Market, string> = {
  all: "Wszystkie",
  PL: "Polska",
  DE: "Niemcy",
  EU: "Reszta UE",
  NON_EU: "Spoza UE",
  UNKNOWN: "Nieustalony",
};

export function parseMarket(value: string | null | undefined): Market {
  return MARKETS.includes(value as Market) ? (value as Market) : "all";
}

/** A well-formed country code, upper case, or null ("XX" and "T1" — Tor — mean unknown). */
export function normalizeCountry(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code) || code === "XX" || code === "ZZ") return null;
  return code;
}

export function marketOf(country: string | null | undefined): MarketBucket {
  const code = normalizeCountry(country);
  if (!code) return "UNKNOWN";
  if (code === "PL" || code === "DE") return code;
  return EU_COUNTRIES.has(code) ? "EU" : "NON_EU";
}

export function inMarket(country: string | null | undefined, market: Market): boolean {
  return market === "all" || marketOf(country) === market;
}

/** Where the country of a request comes from (Vercel's edge sets this header from the IP). */
export const IP_COUNTRY_SOURCE = "vercel-ip";

/**
 * Country of the request's IP from Vercel's geolocation header (the same value
 * `geolocation()` of @vercel/functions reads). Null locally and when Vercel does not know it.
 */
export function requestCountry(request: Request): string | null {
  return normalizeCountry(request.headers.get("x-vercel-ip-country"));
}

/**
 * The market a campaign was aimed at, from its utm_campaign: "stolatci_de_pl" -> "DE"
 * (brand, market, language). Only the code right after "stolatci" counts; anything else -> null.
 */
export function campaignCountry(search: string | undefined): string | null {
  const campaign = new URLSearchParams(search ?? "").get("utm_campaign")?.trim();
  const match = campaign?.match(/^stolatci[._-]([a-z]{2})(?:[._-]|$)/i);
  return normalizeCountry(match?.[1]);
}

export type VerificationStatus = "potwierdzony" | "jedno_zrodlo" | "do_weryfikacji" | "nieustalony";

export const STATUS_LABELS: Record<VerificationStatus, string> = {
  potwierdzony: "potwierdzony (co najmniej 2 zgodne źródła)",
  jedno_zrodlo: "jedno źródło",
  do_weryfikacji: "do weryfikacji (sprzeczne dane)",
  nieustalony: "nieustalony",
};

export interface CountryEvidence {
  /** Country of the IP address at the order (Vercel). */
  ip?: string | null;
  /** Country of the billing address the customer gave the payment operator. */
  billing?: string | null;
  /** Country that issued the card (BIN). A Polish card in Germany is common. */
  card?: string | null;
  /** Country of the bank account or wallet (BLIK and Polish pay-by-link banks: PL). */
  payment?: string | null;
}

export interface CustomerCountry {
  country: string | null;
  status: VerificationStatus;
  /** Which sources agree with the chosen country, and which disagree. */
  agreeing: Array<keyof CountryEvidence>;
  conflicting: Array<keyof CountryEvidence>;
}

/**
 * The customer's country from the evidence. Where the customer is (IP, billing address) weighs
 * more than how they pay (card issuer, bank): many Poles abroad pay with Polish cards and BLIK.
 * - the billing address wins, otherwise the IP; card and bank only when nothing else is known;
 * - "do_weryfikacji" when the IP and the billing address disagree;
 * - "potwierdzony" when at least two sources agree and none of IP/billing disagrees.
 * A card or bank from another country than the chosen one is listed as conflicting but does
 * not by itself make the order "do weryfikacji".
 */
export function resolveCustomerCountry(evidence: CountryEvidence): CustomerCountry {
  const e = {
    ip: normalizeCountry(evidence.ip),
    billing: normalizeCountry(evidence.billing),
    card: normalizeCountry(evidence.card),
    payment: normalizeCountry(evidence.payment),
  };
  const country = e.billing ?? e.ip ?? e.card ?? e.payment;
  if (!country) return { country: null, status: "nieustalony", agreeing: [], conflicting: [] };
  const keys = (Object.keys(e) as Array<keyof typeof e>).filter((k) => e[k]);
  const agreeing = keys.filter((k) => e[k] === country);
  const conflicting = keys.filter((k) => e[k] !== country);
  const strongConflict = Boolean(e.ip && e.billing && e.ip !== e.billing);
  const status: VerificationStatus = strongConflict ? "do_weryfikacji" : agreeing.length >= 2 ? "potwierdzony" : "jedno_zrodlo";
  return { country, status, agreeing, conflicting };
}

/** UTM tags of the entry page, as they were (clipped), kept with the order. */
export function utmTags(search: string | undefined): Record<string, string> | undefined {
  const params = new URLSearchParams(search ?? "");
  const tags: Record<string, string> = {};
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"]) {
    const value = params.get(key)?.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120);
    if (value) tags[key.slice(4)] = value;
  }
  return Object.keys(tags).length ? tags : undefined;
}
