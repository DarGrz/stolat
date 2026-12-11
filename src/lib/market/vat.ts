/**
 * VAT of sales to consumers in other EU countries (OSS), pure functions.
 *
 * Nothing is switched on by itself: until the admin picks a mode (after the accountant's
 * decision) no VAT is recorded. The VAT of a paid order is written once and kept as it was,
 * even if the mode or the rates change later.
 */
import { EU_COUNTRIES, normalizeCountry, type VerificationStatus } from "./country";

/**
 * "off": not configured, nothing recorded (default).
 * "pl": Polish VAT on every sale (below the EU threshold, without opting for OSS).
 * "destination": the rate of the consumer's EU country (OSS) when the country is established,
 * otherwise Polish VAT.
 */
export type VatMode = "off" | "pl" | "destination";
export const VAT_MODES: VatMode[] = ["off", "pl", "destination"];
export const VAT_MODE_LABELS: Record<VatMode, string> = {
  off: "Nieskonfigurowany — VAT nie jest zapisywany",
  pl: "Stawka polska dla wszystkich sprzedaży",
  destination: "Stawka kraju konsumenta (OSS) dla sprzedaży do innych krajów UE",
};

/** The EU threshold for cross-border B2C sales of electronic services: EUR 10,000 = PLN 42,000 net. */
export const OSS_THRESHOLD_GROSZE = 42_000_00;
export const ALERT_LEVELS = [75, 90, 100] as const;

export interface ManualSale {
  id: string;
  /** Year the sale counts toward. */
  year: number;
  /** Net amount in grosze of other services sold cross-border to EU consumers. */
  netGrosze: number;
  note: string;
}

export interface AdCost {
  id: string;
  /** "YYYY-MM". */
  month: string;
  market: "PL" | "DE" | "EU" | "NON_EU" | "UNKNOWN";
  grossGrosze: number;
  note: string;
}

export interface MarketSettings {
  vatMode: VatMode;
  /** Standard VAT rates in percent per country; PL is required for both modes. */
  vatRates: Record<string, number>;
  /** Who switched the mode and when (for the record). */
  vatModeChangedAt?: string;
  vatModeChangedBy?: string;
  /** Statuses that are enough for the consumer's country rate (OSS). */
  ossStatuses: VerificationStatus[];
  manualSales: ManualSale[];
  adCosts: AdCost[];
  /** PLN per USD for production costs (providers bill in USD). */
  usdPln: number;
}

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  vatMode: "off",
  // Only the two markets of the test; others are added in the panel when needed.
  vatRates: { PL: 23, DE: 19 },
  ossStatuses: ["potwierdzony", "jedno_zrodlo"],
  manualSales: [],
  adCosts: [],
  usdPln: 3.7,
};

/** Settings as stored (any shape) -> a complete, valid settings object. */
export function normalizeMarketSettings(raw: unknown): MarketSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<MarketSettings>;
  const rates: Record<string, number> = {};
  for (const [k, v] of Object.entries({ ...DEFAULT_MARKET_SETTINGS.vatRates, ...(r.vatRates ?? {}) })) {
    const code = normalizeCountry(k);
    if (code && typeof v === "number" && v >= 0 && v < 100) rates[code] = v;
  }
  const statuses = Array.isArray(r.ossStatuses)
    ? r.ossStatuses.filter((s): s is VerificationStatus => ["potwierdzony", "jedno_zrodlo", "do_weryfikacji"].includes(s))
    : DEFAULT_MARKET_SETTINGS.ossStatuses;
  return {
    vatMode: VAT_MODES.includes(r.vatMode as VatMode) ? (r.vatMode as VatMode) : "off",
    vatRates: rates,
    vatModeChangedAt: r.vatModeChangedAt,
    vatModeChangedBy: r.vatModeChangedBy,
    ossStatuses: statuses,
    manualSales: Array.isArray(r.manualSales) ? r.manualSales.filter((s) => Number.isInteger(s?.netGrosze) && Number.isInteger(s?.year)) : [],
    adCosts: Array.isArray(r.adCosts) ? r.adCosts.filter((c) => Number.isInteger(c?.grossGrosze) && /^\d{4}-\d{2}$/.test(c?.month ?? "")) : [],
    usdPln: typeof r.usdPln === "number" && r.usdPln > 0 && r.usdPln < 20 ? r.usdPln : DEFAULT_MARKET_SETTINGS.usdPln,
  };
}

export interface VatRecord {
  vatCountry: string;
  vatRate: number;
  vatAmount: number;
  netAmount: number;
  grossAmount: number;
  taxScheme: "PL" | "OSS";
  /** Why this rate (shown in the export). */
  reason: string;
}

/** Net and VAT from a gross amount in grosze (VAT included in the price). */
export function splitGross(grossGrosze: number, ratePercent: number): { net: number; vat: number } {
  const net = Math.round((grossGrosze * 100) / (100 + ratePercent));
  return { net, vat: grossGrosze - net };
}

/**
 * The VAT of a completed sale under the chosen mode, or null when no mode is set (or the
 * Polish rate is missing). Never throws.
 */
export function computeVat(
  settings: Pick<MarketSettings, "vatMode" | "vatRates" | "ossStatuses">,
  sale: { grossGrosze: number; customerCountry: string | null; status: VerificationStatus },
): VatRecord | null {
  if (settings.vatMode === "off") return null;
  const plRate = settings.vatRates.PL;
  if (typeof plRate !== "number") return null;
  const pl = (reason: string): VatRecord => {
    const { net, vat } = splitGross(sale.grossGrosze, plRate);
    return { vatCountry: "PL", vatRate: plRate, vatAmount: vat, netAmount: net, grossAmount: sale.grossGrosze, taxScheme: "PL", reason };
  };
  if (settings.vatMode === "pl") return pl("tryb: stawka polska");
  const country = normalizeCountry(sale.customerCountry);
  if (!country || country === "PL") return pl(country ? "sprzedaż krajowa" : "kraj klienta nieustalony");
  if (!EU_COUNTRIES.has(country)) return pl(`klient spoza UE (${country}) — do oceny księgowej`);
  if (!settings.ossStatuses.includes(sale.status)) return pl(`kraj ${country} nie jest wystarczająco potwierdzony (${sale.status})`);
  const rate = settings.vatRates[country];
  if (typeof rate !== "number") return pl(`brak stawki VAT dla ${country} w ustawieniach`);
  const { net, vat } = splitGross(sale.grossGrosze, rate);
  return { vatCountry: country, vatRate: rate, vatAmount: vat, netAmount: net, grossAmount: sale.grossGrosze, taxScheme: "OSS", reason: `OSS: konsument w ${country}` };
}

export type SaleKind = "krajowa" | "transgraniczna_ue" | "poza_ue" | "nieustalona";
export const SALE_KIND_LABELS: Record<SaleKind, string> = {
  krajowa: "krajowa (PL)",
  transgraniczna_ue: "transgraniczna UE",
  poza_ue: "poza UE",
  nieustalona: "nieustalona",
};

export function saleKind(customerCountry: string | null | undefined): SaleKind {
  const c = normalizeCountry(customerCountry);
  if (!c) return "nieustalona";
  if (c === "PL") return "krajowa";
  return EU_COUNTRIES.has(c) ? "transgraniczna_ue" : "poza_ue";
}

export interface ThresholdSale {
  /** When it was paid (ISO). */
  paidAt: string;
  customerCountry: string | null;
  grossGrosze: number;
  /** Net recorded at payment, if any. */
  netAmount?: number | null;
}

export interface ThresholdYear {
  year: number;
  /** Net cross-border EU sales of this shop (recorded net, or estimated with the Polish rate). */
  shopNetGrosze: number;
  /** Part of shopNetGrosze that is an estimate (no VAT recorded at payment). */
  estimatedNetGrosze: number;
  manualNetGrosze: number;
  totalNetGrosze: number;
  percent: number;
  /** Highest alert level reached (75, 90, 100) or null. */
  level: (typeof ALERT_LEVELS)[number] | null;
  orders: number;
}

/** Year in Polish time. */
export function warsawYear(iso: string): number {
  return Number(new Date(iso).toLocaleString("en-CA", { timeZone: "Europe/Warsaw", year: "numeric" }));
}

/** The OSS threshold counter for one calendar year: cross-border EU B2C sales plus manual entries. */
export function thresholdForYear(year: number, sales: ThresholdSale[], manual: ManualSale[], plRate = 23): ThresholdYear {
  let shopNet = 0;
  let estimated = 0;
  let orders = 0;
  for (const s of sales) {
    if (saleKind(s.customerCountry) !== "transgraniczna_ue" || warsawYear(s.paidAt) !== year) continue;
    orders++;
    if (typeof s.netAmount === "number") shopNet += s.netAmount;
    else {
      const net = splitGross(s.grossGrosze, plRate).net;
      shopNet += net;
      estimated += net;
    }
  }
  const manualNet = manual.filter((m) => m.year === year).reduce((sum, m) => sum + m.netGrosze, 0);
  const total = shopNet + manualNet;
  const percent = (total / OSS_THRESHOLD_GROSZE) * 100;
  const level = [...ALERT_LEVELS].reverse().find((l) => percent >= l) ?? null;
  return { year, shopNetGrosze: shopNet, estimatedNetGrosze: estimated, manualNetGrosze: manualNet, totalNetGrosze: total, percent, level, orders };
}
