/**
 * Per-market numbers for the admin panel: visits, generated songs, purchases, conversion,
 * gross / net / VAT sales, average order, production and ad costs, profit.
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { marketFromRow } from "@/lib/orders-store";
import { marketOf, MARKETS, type Market, type MarketBucket } from "./country";
import { splitGross, type MarketSettings } from "./vat";
import type { OrderMarket } from "@/types/order";

/** Start of the last `days` days and the current year in Polish time (for server pages). */
export function periodStart(days: number, now = Date.now()): { since: string; year: number } {
  return { since: new Date(now - days * 86_400_000).toISOString(), year: Number(new Date(now).toLocaleString("en-CA", { timeZone: "Europe/Warsaw", year: "numeric" })) };
}

export interface StatsOrder {
  id: string;
  createdAt: string;
  paid: boolean;
  amountGrosze: number;
  /** A song was generated for it (before or after payment). */
  songGenerated: boolean;
  costUsd: number;
  market?: OrderMarket;
}

export interface StatsVisit {
  ipCountry: string | null;
}

export interface MarketRow {
  market: Market;
  visits: number;
  orders: number;
  songs: number;
  purchases: number;
  /** Purchases per visit (null without visits). */
  conversion: number | null;
  grossGrosze: number;
  netGrosze: number;
  vatGrosze: number;
  /** Part of net/VAT estimated with the Polish rate (no VAT recorded at payment). */
  estimatedGrosze: number;
  aovGrosze: number | null;
  productionCostGrosze: number;
  adCostGrosze: number | null;
  profitGrosze: number | null;
}

/** "YYYY-MM" months from `since` to now (Polish time not needed at month precision). */
function monthsSince(sinceIso: string, now = new Date()): Set<string> {
  const months = new Set<string>();
  const d = new Date(sinceIso);
  d.setUTCDate(1);
  while (d <= now) {
    months.add(d.toISOString().slice(0, 7));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return months;
}

export function computeMarketStats(orders: StatsOrder[], visits: StatsVisit[], settings: MarketSettings, sinceIso: string, now = new Date()): MarketRow[] {
  const plRate = settings.vatRates.PL ?? 23;
  const months = monthsSince(sinceIso, now);
  const adCosts = settings.adCosts.filter((c) => months.has(c.month));
  return MARKETS.map((market) => {
    const inBucket = (bucket: MarketBucket) => market === "all" || bucket === market;
    const own = orders.filter((o) => inBucket(marketOf(o.market?.customerCountry)));
    const paid = own.filter((o) => o.paid);
    let gross = 0, net = 0, vat = 0, estimated = 0;
    for (const o of paid) {
      const g = o.market?.grossAmount ?? o.amountGrosze;
      gross += g;
      if (typeof o.market?.netAmount === "number" && typeof o.market.vatAmount === "number") {
        net += o.market.netAmount;
        vat += o.market.vatAmount;
      } else {
        const split = splitGross(g, plRate);
        net += split.net;
        vat += split.vat;
        estimated += split.net;
      }
    }
    const productionCost = Math.round(own.reduce((sum, o) => sum + o.costUsd, 0) * settings.usdPln * 100);
    const ads = adCosts.filter((c) => market === "all" || c.market === market);
    const adCost = ads.length ? ads.reduce((sum, c) => sum + c.grossGrosze, 0) : null;
    const visitCount = visits.filter((v) => inBucket(marketOf(v.ipCountry))).length;
    return {
      market,
      visits: visitCount,
      orders: own.length,
      songs: own.filter((o) => o.songGenerated).length,
      purchases: paid.length,
      conversion: visitCount ? paid.length / visitCount : null,
      grossGrosze: gross,
      netGrosze: net,
      vatGrosze: vat,
      estimatedGrosze: estimated,
      aovGrosze: paid.length ? Math.round(gross / paid.length) : null,
      productionCostGrosze: productionCost,
      adCostGrosze: adCost,
      // Ad invoices are taken as net costs (Meta bills without Polish VAT for businesses).
      profitGrosze: adCost === null ? null : net - productionCost - adCost,
    };
  });
}

type OrderRow = Parameters<typeof marketFromRow>[0] & { id: string; created_at: string; payment_status: string; amount_grosze: number };
type ProdRow = { order_id: string; createdByAdmin: boolean | null; costUsd: number | null; musicTask: string | null };

/** Customer orders (not admin films) placed since the given time, with their market and costs. */
export async function loadStatsOrders(sinceIso: string): Promise<{ orders: StatsOrder[]; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { orders: [], error: "Brak bazy danych." };
  const rows: OrderRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("orders").select("*").gte("created_at", sinceIso).order("created_at").range(from, from + 999);
    if (error) return { orders: [], error: error.message };
    rows.push(...((data ?? []) as OrderRow[]));
    if ((data ?? []).length < 1000) break;
  }
  const prods = new Map<string, ProdRow>();
  for (let i = 0; i < rows.length; i += 200) {
    const ids = rows.slice(i, i + 200).map((r) => r.id);
    const { data, error } = await db.from("productions")
      .select("order_id, createdByAdmin:parameters_json->createdByAdmin, costUsd:parameters_json->costs->totalUsd, musicTask:parameters_json->musicJob->>providerJobId")
      .in("order_id", ids);
    if (error) return { orders: [], error: error.message };
    for (const p of (data ?? []) as unknown as ProdRow[]) prods.set(p.order_id, p);
  }
  return {
    orders: rows.filter((r) => prods.get(r.id)?.createdByAdmin !== true).map((r) => {
      const p = prods.get(r.id);
      return {
        id: r.id,
        createdAt: r.created_at,
        paid: r.payment_status === "paid",
        amountGrosze: r.amount_grosze,
        songGenerated: Boolean(p?.musicTask),
        costUsd: typeof p?.costUsd === "number" ? p.costUsd : Number(p?.costUsd ?? 0) || 0,
        market: marketFromRow(r),
      };
    }),
  };
}

/** Visits since the given time with their IP country (all unknown before migration 0020). */
export async function loadStatsVisits(sinceIso: string): Promise<{ visits: StatsVisit[]; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { visits: [], error: "Brak bazy danych." };
  const visits: StatsVisit[] = [];
  let column = "ip_country";
  for (let from = 0; ; from += 1000) {
    let { data, error } = await db.from("visits").select(column).gte("created_at", sinceIso).order("created_at").range(from, from + 999);
    if (error && column === "ip_country" && /ip_country/.test(error.message)) {
      column = "id";
      ({ data, error } = await db.from("visits").select(column).gte("created_at", sinceIso).order("created_at").range(from, from + 999));
    }
    if (error) return { visits, error: error.message };
    for (const r of (data ?? []) as unknown as Array<{ ip_country?: string | null }>) visits.push({ ipCountry: r.ip_country ?? null });
    if ((data ?? []).length < 1000) return { visits };
  }
}
