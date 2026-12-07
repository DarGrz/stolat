import { googleClickIds } from "@/lib/attribution";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { OrderRecord } from "@/types/order";

/**
 * Paid orders as an offline click conversions CSV for Google Ads' Data Manager (Cele →
 * Konwersje → Przesłane pliki → Menedżer danych → Wysyłanie pliku → konwersje offline). Only
 * purchases the browser never reported (no purchase claimed on the confirmation page: a blocked
 * tag, a closed page), so the upload never counts a purchase twice, and only orders whose
 * customer accepted marketing cookies.
 */

export interface ConversionRow {
  orderId: string;
  gclid: string;
  /** Order time in Polish time with its offset, "yyyy-MM-dd HH:mm:ss+01:00". */
  time: string;
  value: number;
  /** Where the click id came from: saved with the order, or the customer's earlier visit (same IP). */
  from: "order" | "visit";
}

const warsaw = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hour12: false,
});

export function warsawTime(iso: string): string {
  const date = new Date(iso);
  const local = warsaw.format(date).replace("T", " ");
  // Warsaw's offset at that moment (+01:00 in winter, +02:00 in summer).
  const asUtc = Date.parse(`${local.replace(" ", "T")}Z`);
  const minutes = Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
  const sign = minutes >= 0 ? "+" : "-";
  const abs = Math.abs(minutes);
  return `${local}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** Clicks are attributed for up to 30 days in our setup: older visits are not searched. */
const LOOKBACK_MS = 30 * 86_400_000;

/** The latest Google click id of a visit from this IP before the order (orders saved before click ids were). */
async function clickIdFromVisits(ip: string, before: string): Promise<string | undefined> {
  const db = getSupabaseAdmin();
  if (!db) return undefined;
  const { data } = await db.from("visits")
    .select("search, created_at")
    .eq("ip", ip.slice(0, 64))
    .gte("created_at", new Date(new Date(before).getTime() - LOOKBACK_MS).toISOString())
    .lte("created_at", before)
    .ilike("search", "%gclid=%")
    .order("created_at", { ascending: false })
    .limit(1);
  return data?.[0] ? googleClickIds(String(data[0].search)).gclid : undefined;
}

/** Orders whose confirmation page already reported the purchase (to Google and Meta). */
async function reportedOrderIds(ids: string[]): Promise<Set<string>> {
  const db = getSupabaseAdmin();
  if (!db || !ids.length) return new Set();
  const { data, error } = await db.from("meta_purchase_events").select("order_id").in("order_id", ids);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => String(r.order_id)));
}

export async function conversionRows(orders: OrderRecord[]): Promise<ConversionRow[]> {
  const rows: ConversionRow[] = [];
  const reported = await reportedOrderIds(orders.map((o) => o.id));
  for (const o of orders) {
    if (o.paymentStatus !== "paid" || o.createdByAdmin || !o.visitor?.marketing || reported.has(o.id)) continue;
    let gclid = o.visitor.gclid;
    let from: ConversionRow["from"] = "order";
    if (!gclid && o.visitor.ip) {
      gclid = await clickIdFromVisits(o.visitor.ip, o.createdAt);
      from = "visit";
    }
    if (!gclid) continue;
    rows.push({ orderId: o.id, gclid, time: warsawTime(o.createdAt), value: o.amountGrosze / 100, from });
  }
  return rows;
}

const csvField = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/**
 * The Data Manager file: a header row and one row per purchase. Map the columns to "Google Click
 * ID" (GCLID), "Data i godzina konwersji", "Wartość konwersji", "Waluta", "Identyfikator wiersza"
 * (Order ID) and "Źródło zdarzeń" (Event Source).
 */
export function conversionsCsv(rows: ConversionRow[]): string {
  return [
    "Google Click ID,Conversion Time,Conversion Value,Conversion Currency,Order ID,Event Source",
    ...rows.map((r) => [r.gclid, r.time, r.value.toFixed(2), "PLN", r.orderId, "WEB"].map(csvField).join(",")),
  ].join("\n") + "\n";
}
