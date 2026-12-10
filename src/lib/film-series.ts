/**
 * "Seria filmów": admin films planned ahead (e.g. the most popular names) and published on
 * YouTube and Facebook. The production runner starts one when its time has come, one at a
 * time, and only while no other film is being made, so a customer's order never waits.
 * Each film draws its own mood and gift, so the channel does not fill with copies.
 */
import { createHash } from "crypto";
import { APP_CONFIG } from "@/lib/config";
import { createAdminFilm } from "@/lib/admin-film";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { namedayPicks } from "@/lib/namedays";
import { capitalizeName } from "@/lib/validation/names";
import type { AdminOrderInput } from "@/lib/validation/admin-order";
import type { OrderMotif } from "@/types/order";

export type SeriesOccasion = "urodziny" | "imieniny";

export interface SeriesItem {
  id: string;
  recipientName: string;
  occasion: SeriesOccasion;
  scheduledFor: string;
  orderId: string | null;
  startedAt: string | null;
  error: string | null;
}

/** Gifts drawn for series films: no singers (their lip-sync costs about 2 $ more a film). */
export const SERIES_MOTIFS: OrderMotif[] = ["tort", "balony", "niespodzianka", "orkiestra_deta", "orkiestra_gornicza", "gorale", "folk", "akordeon", "kot"];
/** In turn, so the card style alternates: the thumbnail look (wesoła, zabawna) and the classic card (uroczysta, wzruszająca). */
export const SERIES_MOODS: AdminOrderInput["mood"][] = ["wesola", "uroczysta", "zabawna", "wzruszajaca"];
/** Production states in which nothing is being made any more. */
const IDLE_STATES = ["queued", "completed", "failed", "cancelled", "consent_required", "email_failed", "email_sending", "published"];
const ZONE = "Europe/Warsaw";
export const MAX_SERIES_NAMES = 200;

/** Names typed one per line (or separated by commas): capitalized, without repeats. */
export function parseSeriesNames(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const name = capitalizeName(raw.trim().replace(/\s+/g, " "));
    if (name.length < 2 || name.length > 40 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return names;
}

/** "9:00, 13:30, 18" → ["09:00", "13:30", "18:00"], sorted, without repeats. */
export function parseSeriesTimes(text: string): string[] {
  const times = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(raw.trim());
    if (!m) continue;
    const h = Number(m[1]), min = Number(m[2] ?? 0);
    if (h > 23 || min > 59) continue;
    times.add(`${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  return [...times].sort();
}

/** Minutes Warsaw is ahead of UTC at this moment (60 in winter, 120 in summer). */
function zoneOffsetMinutes(at: Date): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(at).map((p) => [p.type, p.value]));
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return Math.round((local - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** A Warsaw wall-clock time on a day ("2026-12-05", "09:00") as a moment. */
export function warsawTime(day: string, time: string): Date {
  const [y, mo, d] = day.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - zoneOffsetMinutes(new Date(guess)) * 60000;
  // Around a clock change the offset of the guess can differ from that of the result.
  return new Date(guess - zoneOffsetMinutes(new Date(first)) * 60000);
}

/** Today in Warsaw, "YYYY-MM-DD". */
export function warsawToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(now);
}

/**
 * Gives every name the next free time: the times of each day from `startDay` on, skipping
 * times already taken by planned films and those already past.
 */
export function planSeries(names: string[], times: string[], startDay: string, taken: Set<string> = new Set(), now = new Date()): Array<{ name: string; at: Date }> {
  const plan: Array<{ name: string; at: Date }> = [];
  if (!times.length) return plan;
  const [y, m, d] = startDay.split("-").map(Number);
  let i = 0;
  for (let day = 0; i < names.length && day < 3660; day++) {
    const date = new Date(Date.UTC(y, m - 1, d + day)).toISOString().slice(0, 10);
    for (const time of times) {
      if (i >= names.length) break;
      const at = warsawTime(date, time);
      if (at.getTime() <= now.getTime() || taken.has(at.toISOString())) continue;
      plan.push({ name: names[i++], at });
    }
  }
  return plan;
}

const draw = <T>(list: T[], seed: string, salt: string): T =>
  list[createHash("sha256").update(`${seed}:${salt}`).digest().readUInt32BE(0) % list.length];

/** What a series film is made of: the name, the occasion, the mood (in turn: the `index`-th series film) and a drawn gift. */
export function seriesFilmInput(item: Pick<SeriesItem, "id" | "recipientName" | "occasion">, index?: number): AdminOrderInput {
  return {
    occasionType: item.occasion,
    recipientName: item.recipientName,
    mood: index === undefined ? draw(SERIES_MOODS, item.id, "mood") : SERIES_MOODS[index % SERIES_MOODS.length],
    motif: draw(SERIES_MOTIFS, item.id, "motif"),
    musicStyle: "biesiadna",
    performers: "none",
    publish: true,
    subscribeButton: false,
    audioOnly: false,
    prompts: {},
  };
}

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji Supabase dla serii filmów.");
  return supabase;
}

type Row = { id: string; recipient_name: string; occasion: SeriesOccasion; scheduled_for: string; order_id: string | null; started_at: string | null; error: string | null };
const toItem = (r: Row): SeriesItem => ({
  id: r.id, recipientName: r.recipient_name, occasion: r.occasion, scheduledFor: r.scheduled_for,
  orderId: r.order_id, startedAt: r.started_at, error: r.error,
});

/** Films still to come (oldest first) and the latest started ones. */
export async function listSeries(): Promise<{ planned: SeriesItem[]; started: SeriesItem[] }> {
  const [planned, started] = await Promise.all([
    db().from("film_series_items").select("*").is("started_at", null).order("scheduled_for", { ascending: true }).limit(500),
    db().from("film_series_items").select("*").not("started_at", "is", null).order("started_at", { ascending: false }).limit(50),
  ]);
  const error = planned.error ?? started.error;
  if (error) throw new Error(`Nie udało się pobrać serii filmów: ${error.message}`);
  return { planned: (planned.data as Row[]).map(toItem), started: (started.data as Row[]).map(toItem) };
}

/** Plans the names at the given times; returns how many films were planned. */
export async function addSeries(names: string[], times: string[], startDay: string, occasion: SeriesOccasion): Promise<SeriesItem[]> {
  const { planned } = await listSeries();
  const taken = new Set(planned.map((p) => new Date(p.scheduledFor).toISOString()));
  const plan = planSeries(names, times, startDay, taken);
  if (!plan.length) return [];
  const { data, error } = await db().from("film_series_items")
    .insert(plan.map((p) => ({ recipient_name: p.name, occasion, scheduled_for: p.at.toISOString() })))
    .select("*");
  if (error) throw new Error(`Nie udało się zaplanować filmów: ${error.message}`);
  return (data as Row[]).map(toItem);
}

/** Removes one planned film, or every one not started yet. */
export async function removePlanned(id?: string): Promise<void> {
  let q = db().from("film_series_items").delete().is("started_at", null);
  if (id) q = q.eq("id", id);
  const { error } = await q;
  if (error) throw new Error(`Nie udało się usunąć: ${error.message}`);
}

/** Whether any film (a customer's or the admin's) is being made now. */
async function productionBusy(): Promise<boolean> {
  const { data, error } = await db().from("productions").select("order_id")
    .not("state", "in", `(${IDLE_STATES.join(",")})`).limit(1);
  if (error) throw new Error(`Nie udało się sprawdzić kolejki produkcji: ${error.message}`);
  return Boolean(data?.length);
}

const filmEmail = () => process.env.ADMIN_EMAILS?.split(",").map((e) => e.trim()).find(Boolean) || APP_CONFIG.supportEmail;

/**
 * Starts the oldest planned film whose time has come, when nothing else is being made.
 * Called by the production runner about once a minute.
 */
export async function startDueSeriesFilm(now = new Date()): Promise<SeriesItem | null> {
  const { data, error } = await db().from("film_series_items").select("*")
    .is("started_at", null).lte("scheduled_for", now.toISOString())
    .order("scheduled_for", { ascending: true }).limit(1);
  if (error) throw new Error(`Nie udało się pobrać serii filmów: ${error.message}`);
  const due = (data as Row[] | null)?.[0];
  if (!due || await productionBusy()) return null;

  // Claimed atomically, so two runners never start the same film.
  const startedAt = new Date().toISOString();
  const { data: claimed, error: claimError } = await db().from("film_series_items")
    .update({ started_at: startedAt }).eq("id", due.id).is("started_at", null).select("id");
  if (claimError) throw new Error(`Nie udało się zarezerwować filmu serii: ${claimError.message}`);
  if (!claimed?.length) return null;

  const item = toItem({ ...due, started_at: startedAt });
  try {
    // The mood (and with it the card style) goes in turn: how many series films were started before.
    const { count } = await db().from("film_series_items").select("id", { count: "exact", head: true }).not("started_at", "is", null);
    const { order } = await createAdminFilm(seriesFilmInput(item, Math.max(0, (count ?? 1) - 1)), filmEmail());
    await db().from("film_series_items").update({ order_id: order.id }).eq("id", item.id);
    return { ...item, orderId: order.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db().from("film_series_items").update({ error: message.slice(0, 500) }).eq("id", item.id);
    throw err;
  }
}

/**
 * Name-day films, planned automatically: every day the most popular names celebrating that day
 * (namedays: up to two men and two women, the most common of them) get a series film: the full
 * film and its Short with the end ad (YouTube, Facebook, Instagram, TikTok); the card style goes in turn.
 * They are made early in the morning, before the morning daily song (started at 5:30), so they are out on the name day itself.
 * Each day is planned once (a site_settings marker): a film removed in the panel is not added back.
 */
export const NAMEDAY_FILMS_PER_DAY = 2;
export const NAMEDAY_FILM_TIMES = ["03:00", "03:30"];
const NAMEDAY_PLANNED_KEY = (date: string) => `nameday_films_planned:${date}`;

/** The day's names for films ("MM-DD"): the most common of its name-day picks, both genders. */
export function namedayFilmNames(dayKey: string, count = NAMEDAY_FILMS_PER_DAY): string[] {
  const picks = namedayPicks(dayKey);
  return [...picks.female, ...picks.male].sort((a, b) => b.count - a.count).slice(0, count).map((n) => n.name);
}

/** Plans today's (if its times are still ahead) and tomorrow's name-day films. Returns the films planned. */
export async function planNamedayFilms(now = new Date()): Promise<SeriesItem[]> {
  const today = warsawToday(now);
  const tomorrow = warsawToday(new Date(now.getTime() + 24 * 3600 * 1000));
  const out: SeriesItem[] = [];
  for (const date of [today, tomorrow]) {
    const key = NAMEDAY_PLANNED_KEY(date);
    const { data: marker, error: markerError } = await db().from("site_settings").select("key").eq("key", key).maybeSingle();
    if (markerError) throw new Error(`Nie udało się sprawdzić planu imienin: ${markerError.message}`);
    if (marker) continue;
    const plan = namedayFilmNames(date.slice(5))
      .map((name, i) => ({ name, at: warsawTime(date, NAMEDAY_FILM_TIMES[i] ?? NAMEDAY_FILM_TIMES[NAMEDAY_FILM_TIMES.length - 1]) }))
      .filter((p) => p.at.getTime() > now.getTime());
    // Today's times already past: nothing for today (mark it, so it is not checked again).
    if (plan.length) {
      const { data, error } = await db().from("film_series_items")
        .insert(plan.map((p) => ({ recipient_name: p.name, occasion: "imieniny", scheduled_for: p.at.toISOString() })))
        .select("*");
      if (error) throw new Error(`Nie udało się zaplanować filmów imieninowych: ${error.message}`);
      out.push(...(data as Row[]).map(toItem));
    }
    const { error: writeError } = await db().from("site_settings")
      .upsert({ key, value: { names: plan.map((p) => p.name), at: now.toISOString() }, updated_at: now.toISOString() });
    if (writeError) throw new Error(`Nie udało się zapisać planu imienin: ${writeError.message}`);
  }
  return out;
}
