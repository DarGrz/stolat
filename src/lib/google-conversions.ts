import { googleClickIds } from "@/lib/attribution";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { OrderRecord } from "@/types/order";

/**
 * Paid orders as a Google Ads "offline click conversions" CSV (Google Ads → Goals →
 * Conversions → Uploads). It catches purchases the browser never reported (a blocked tag, a
 * closed page): Google drops the ones it already counted with the same click and time.
 * Only orders whose customer accepted marketing cookies are included.
 */

export interface ConversionRow {
  orderId: string;
  gclid: string;
  /** Order time in Polish time, "yyyy-MM-dd HH:mm:ss". */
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
  return warsaw.format(new Date(iso)).replace("T", " ");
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

export async function conversionRows(orders: OrderRecord[]): Promise<ConversionRow[]> {
  const rows: ConversionRow[] = [];
  for (const o of orders) {
    if (o.paymentStatus !== "paid" || o.createdByAdmin || !o.visitor?.marketing) continue;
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

/** Google's upload template; `conversionName` must match the conversion action's name in Google Ads. */
export function conversionsCsv(rows: ConversionRow[], conversionName: string): string {
  return [
    "Parameters:TimeZone=Europe/Warsaw",
    "Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency",
    ...rows.map((r) => [r.gclid, conversionName, r.time, r.value.toFixed(2), "PLN"].map(csvField).join(",")),
  ].join("\n") + "\n";
}
