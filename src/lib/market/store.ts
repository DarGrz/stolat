/**
 * Database side of markets: the country of an order when it is placed and when it is paid,
 * the VAT recorded at payment, the market settings and the OSS threshold alerts.
 *
 * Everything here is best effort: it runs after the order or the payment is already saved,
 * in its own update of the market columns only, and never throws into checkout or payment.
 */
import { orderStore } from "@/lib/orders-store";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import Stripe from "stripe";
import { payuConfig, retrievePayUOrder, retrievePayUTransactions, type PayUOrder } from "@/services/payments/payu";
import { sendAdminNoticeEmail } from "@/services/email/email-service";
import { formatPricePln } from "@/lib/config";
import type { OrderRecord } from "@/types/order";
import { IP_COUNTRY_SOURCE, resolveCustomerCountry } from "./country";
import { fetchStripeEvidence, payuEvidence, type PaymentEvidence } from "./payment-evidence";
import {
  computeVat, normalizeMarketSettings, saleKind, OSS_THRESHOLD_GROSZE, thresholdForYear, warsawYear,
  type MarketSettings, type ThresholdSale,
} from "./vat";

const SETTINGS_KEY = "market_settings";
const ALERTS_KEY = "oss_threshold_alerts";

/** Which payment confirmed the order, so its country evidence can be read back. */
export type PaymentRef =
  | { provider: "stripe"; sessionId: string }
  | { provider: "payu"; payuOrderId: string; payment?: PayUOrder };

const log = (msg: string, err?: unknown) => console.error(`[market] ${msg}`, err instanceof Error ? err.message : err ?? "");

/** Rejects after `ms` (a slow operator never holds the payment request long). */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([promise, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`timeout ${ms} ms`)), ms); })])
    .finally(() => clearTimeout(timer));
}

/** Missing 0020 columns: the order works, only the country is not kept. */
const missingColumns = (message: string) => /column|schema cache/i.test(message);

/**
 * Country of a new order (IP and campaign), saved right after the order. The customer's country
 * is the IP country for now ("jedno źródło"), refined when the payment completes.
 */
export async function recordOrderOrigin(orderId: string, origin: { ipCountry: string | null; campaignCountry: string | null }): Promise<void> {
  try {
    const db = getSupabaseAdmin();
    if (!db) return;
    const resolved = resolveCustomerCountry({ ip: origin.ipCountry });
    const now = new Date().toISOString();
    const { error } = await db.from("orders").update({
      ip_country: origin.ipCountry,
      ip_country_source: origin.ipCountry ? IP_COUNTRY_SOURCE : null,
      campaign_country: origin.campaignCountry,
      customer_country: resolved.country,
      country_verification_status: resolved.status,
      country_evidence: { ip: origin.ipCountry, ipSource: origin.ipCountry ? IP_COUNTRY_SOURCE : null, campaign: origin.campaignCountry },
      country_detected_at: now,
    }).eq("id", orderId);
    if (error) log(missingColumns(error.message) ? "brak kolumn kraju (uruchom migrację 0020_market_country.sql)" : "zapis kraju zamówienia", error.message);
  } catch (err) {
    log("zapis kraju zamówienia", err);
  }
}

async function paymentEvidence(order: OrderRecord, ref: PaymentRef | undefined): Promise<PaymentEvidence | null> {
  const stripeSession = ref?.provider === "stripe" ? ref.sessionId : !ref && !order.jobIds?.payu ? order.jobIds?.stripeEmbedded : undefined;
  if (stripeSession) {
    // Not getStripe() from payments.ts: that module calls this one (no import cycle).
    const secret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
    return secret ? fetchStripeEvidence(new Stripe(secret), stripeSession) : { provider: "stripe" };
  }
  const payuOrderId = ref?.provider === "payu" ? ref.payuOrderId : order.jobIds?.payu;
  const cfg = payuConfig();
  if (!payuOrderId || !cfg) return null;
  const [payuOrder, transactions] = await Promise.all([
    ref?.provider === "payu" && ref.payment?.payMethod ? Promise.resolve(ref.payment) : retrievePayUOrder(cfg, payuOrderId).catch(() => null),
    retrievePayUTransactions(cfg, payuOrderId).catch(() => []),
  ]);
  return payuEvidence(payuOrder, transactions);
}

/**
 * After a confirmed payment: the payment's country evidence, the customer's country with its
 * verification status and, when a VAT mode is on, the VAT of the sale (written once).
 */
export async function recordPaymentMarket(order: OrderRecord, ref?: PaymentRef): Promise<void> {
  try {
    const db = getSupabaseAdmin();
    if (!db || order.createdByAdmin) return;
    const { data: row, error: readError } = await db.from("orders")
      .select("ip_country, ip_country_source, campaign_country, paid_at, vat_recorded_at, amount_grosze")
      .eq("id", order.id).maybeSingle();
    if (readError || !row) {
      if (readError) log(missingColumns(readError.message) ? "brak kolumn kraju (uruchom migrację 0020_market_country.sql)" : "odczyt zamówienia", readError.message);
      return;
    }
    const evidence = await within(paymentEvidence(order, ref), 8000).catch((err) => {
      log(`dane płatności ${order.id}`, err);
      return null;
    });
    // The payer's address, apart from the market columns (its own column; never stops the rest).
    if (evidence?.payerEmail) await orderStore.setPayerEmailAsync(order.id, evidence.payerEmail).catch(() => undefined);
    const resolved = resolveCustomerCountry({
      ip: row.ip_country, billing: evidence?.billingCountry, card: evidence?.cardCountry, payment: evidence?.paymentCountry,
    });
    const now = new Date().toISOString();
    const { error } = await db.from("orders").update({
      card_country: evidence?.cardCountry ?? null,
      billing_country: evidence?.billingCountry ?? null,
      payment_country: evidence?.paymentCountry ?? null,
      payment_provider: evidence?.provider ?? null,
      payment_method: evidence?.method?.slice(0, 60) ?? null,
      ...(row.paid_at ? {} : { paid_at: now }),
      customer_country: resolved.country,
      country_verification_status: resolved.status,
      country_evidence: {
        ip: row.ip_country ?? null, ipSource: row.ip_country_source ?? null, campaign: row.campaign_country ?? null,
        billing: evidence?.billingCountry ?? null, card: evidence?.cardCountry ?? null, payment: evidence?.paymentCountry ?? null,
        agreeing: resolved.agreeing, conflicting: resolved.conflicting,
      },
      country_detected_at: now,
    }).eq("id", order.id);
    if (error) log("zapis kraju płatności", error.message);

    if (row.vat_recorded_at) return;
    const settings = await getMarketSettings();
    const vat = computeVat(settings, { grossGrosze: row.amount_grosze, customerCountry: resolved.country, status: resolved.status });
    if (!vat) return;
    const { error: vatError } = await db.from("orders").update({
      vat_country: vat.vatCountry, vat_rate: vat.vatRate, vat_amount: vat.vatAmount, net_amount: vat.netAmount,
      gross_amount: vat.grossAmount, tax_scheme: vat.taxScheme, vat_recorded_at: now,
    }).eq("id", order.id).is("vat_recorded_at", null);
    if (vatError) log("zapis VAT", vatError.message);
    if (saleKind(resolved.country) === "transgraniczna_ue") await checkThresholdAlerts(settings);
  } catch (err) {
    log(`kraj płatności ${order.id}`, err);
  }
}

export async function getMarketSettings(): Promise<MarketSettings> {
  const db = getSupabaseAdmin();
  if (!db) return normalizeMarketSettings(null);
  const { data } = await db.from("site_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
  return normalizeMarketSettings((data as { value?: unknown } | null)?.value);
}

export async function saveMarketSettings(settings: MarketSettings): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Brak konfiguracji bazy danych.");
  const { error } = await db.from("site_settings").upsert({ key: SETTINGS_KEY, value: settings, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać ustawień: ${error.message}`);
}

/** Paid cross-border-candidate sales (customer country set and not PL) since the given time. */
export async function loadThresholdSales(sinceIso: string): Promise<ThresholdSale[]> {
  const db = getSupabaseAdmin();
  if (!db) return [];
  const sales: ThresholdSale[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("orders")
      .select("customer_country, amount_grosze, gross_amount, net_amount, paid_at, created_at")
      .eq("payment_status", "paid").not("customer_country", "is", null).neq("customer_country", "PL")
      .gte("created_at", sinceIso).order("created_at").range(from, from + 999);
    if (error) {
      if (!missingColumns(error.message)) log("licznik progu OSS", error.message);
      return sales;
    }
    for (const r of data ?? []) {
      sales.push({ paidAt: r.paid_at ?? r.created_at, customerCountry: r.customer_country, grossGrosze: r.gross_amount ?? r.amount_grosze, netAmount: r.net_amount });
    }
    if ((data ?? []).length < 1000) return sales;
  }
}

/** E-mail to ADMIN_EMAILS once per level (75, 90, 100%) per year. */
export async function checkThresholdAlerts(settings?: MarketSettings): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) return;
  const s = settings ?? (await getMarketSettings());
  const year = warsawYear(new Date().toISOString());
  const sales = await loadThresholdSales(`${year - 1}-12-31T00:00:00Z`);
  const t = thresholdForYear(year, sales, s.manualSales, s.vatRates.PL ?? 23);
  if (!t.level) return;
  const { data } = await db.from("site_settings").select("value").eq("key", ALERTS_KEY).maybeSingle();
  const sent = ((data as { value?: Record<string, number[]> } | null)?.value ?? {}) as Record<string, number[]>;
  const already = sent[String(year)] ?? [];
  if (already.includes(t.level)) return;
  const { error } = await db.from("site_settings").upsert({ key: ALERTS_KEY, value: { ...sent, [String(year)]: [...already, t.level] }, updated_at: new Date().toISOString() });
  if (error) return log("zapis powiadomienia o progu", error.message);
  const notice = await sendAdminNoticeEmail({
    subject: `⚠️ Próg OSS ${year}: ${Math.floor(t.percent)}% (${formatPricePln(t.totalNetGrosze)} z ${formatPricePln(OSS_THRESHOLD_GROSZE)} netto)`,
    lines: [
      `Sprzedaż transgraniczna do konsumentów w UE w ${year} r. osiągnęła ${t.percent.toFixed(1)}% progu 42 000 zł netto.`,
      `Sklep: ${formatPricePln(t.shopNetGrosze)} netto (${t.orders} zamówień${t.estimatedNetGrosze ? `, w tym szacunek ${formatPricePln(t.estimatedNetGrosze)} bez zapisanego VAT` : ""}), inne usługi wpisane ręcznie: ${formatPricePln(t.manualNetGrosze)}.`,
      t.level >= 100
        ? "Próg przekroczony: od tej sprzedaży obowiązuje VAT kraju konsumenta. Skontaktuj się z księgowością i przełącz tryb VAT w panelu."
        : "Przekaż informację księgowości.",
    ],
    link: "/admin/rynki",
  }).catch((err: unknown) => ({ sent: false, error: err instanceof Error ? err.message : String(err) }));
  if (!notice.sent) log("powiadomienie o progu OSS nie wysłane", "error" in notice ? notice.error : "");
}
