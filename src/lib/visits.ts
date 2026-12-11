import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { parseEntry, type EntryInfo, type Visitor } from "@/lib/attribution";
import { campaignCountry, IP_COUNTRY_SOURCE } from "@/lib/market/country";

/** One visit to the site (its first page), as in the admin "Odwiedziny" tab. */
export interface Visit extends Omit<Visitor, "marketing" | "fbc" | "fbp"> {
  id: string;
  createdAt: string;
  /** The full query string of the first page (utm_*, fbclid…). */
  search?: string;
  /** Country of the IP (Vercel), null when unknown or before migration 0020. */
  ipCountry?: string | null;
  campaignCountry?: string | null;
  /** Orders placed from the same IP address after this visit. */
  orders?: number;
}

/** Crawlers, link previews and uptime checks are not visitors. */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|curl|wget|python|node-fetch|axios|headless|lighthouse|pingdom|uptime|monitor/i;

export function isBot(userAgent: string | undefined): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** Saves one visit (never throws: a lost visit never breaks the page). */
export async function recordVisit(entry: EntryInfo, ip: string | undefined, userAgent: string | undefined, ownHost: string, ipCountry: string | null = null): Promise<boolean> {
  const db = getSupabaseAdmin();
  if (!db || isBot(userAgent) || entry.landing?.startsWith("/admin")) return false;
  const v = parseEntry(entry, ownHost);
  const row = {
    ip: ip?.slice(0, 64),
    user_agent: userAgent?.slice(0, 300),
    source: v.source,
    medium: v.medium,
    campaign: v.campaign,
    referrer: v.referrer,
    landing: v.landing,
    search: entry.search?.slice(0, 500) || null,
  };
  const market = { ip_country: ipCountry, country_source: ipCountry ? IP_COUNTRY_SOURCE : null, campaign_country: campaignCountry(entry.search) };
  let { error } = await db.from("visits").insert({ ...row, ...market });
  // Before migration 0020 the country columns are missing: keep the visit without them.
  if (error && /column|schema cache/i.test(error.message)) ({ error } = await db.from("visits").insert(row));
  if (error) console.error("[visits] insert", error.message);
  return !error;
}

/** The latest visits (newest first), each with the orders placed from its IP afterwards. */
export async function listVisits(days: number, limit = 2000): Promise<{ visits: Visit[]; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { visits: [], error: "Brak bazy danych." };
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const columns = "id, created_at, ip, user_agent, source, medium, campaign, referrer, landing, search";
  type Row = { id: string; created_at: string; ip: string | null; user_agent: string | null; source: string; medium: string | null;
    campaign: string | null; referrer: string | null; landing: string | null; search: string | null; ip_country?: string | null; campaign_country?: string | null };
  const query = async (cols: string) => {
    const res = await db.from("visits").select(cols).gte("created_at", since).order("created_at", { ascending: false }).limit(limit);
    return { data: res.data as unknown as Row[] | null, error: res.error };
  };
  let { data, error } = await query(`${columns}, ip_country, campaign_country`);
  // Before migration 0020: the visits without their country.
  if (error && /ip_country|campaign_country/.test(error.message)) ({ data, error } = await query(columns));
  if (error) {
    return { visits: [], error: /visits/.test(error.message) && /exist|schema cache/i.test(error.message)
      ? "Brak tabeli visits: uruchom supabase/migrations/0012_visits.sql w Supabase (SQL Editor)." : error.message };
  }
  // Paid customer orders only (not admin films), by the IP they were placed from.
  const orders = (await orderStore.listAllAsync()).filter((o) => !o.createdByAdmin && o.paymentStatus === "paid" && o.createdAt >= since);
  const ordersByIp = new Map<string, string[]>();
  for (const o of orders) {
    const ip = o.visitor?.ip;
    if (ip) ordersByIp.set(ip, [...(ordersByIp.get(ip) ?? []), o.createdAt]);
  }
  return {
    visits: (data ?? []).map((r) => ({
      id: r.id, createdAt: r.created_at, ip: r.ip ?? undefined, userAgent: r.user_agent ?? undefined,
      source: r.source, medium: r.medium ?? undefined, campaign: r.campaign ?? undefined,
      referrer: r.referrer ?? undefined, landing: r.landing ?? undefined, search: r.search ?? undefined,
      ipCountry: r.ip_country ?? null, campaignCountry: r.campaign_country ?? null,
      orders: r.ip ? (ordersByIp.get(r.ip) ?? []).filter((at) => at >= r.created_at).length : 0,
    })),
  };
}
