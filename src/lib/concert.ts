/**
 * "Koncert życzeń": the 24/7 YouTube live stream of our published films.
 * The streamer (workers/concert-streamer) asks /api/concert/next for each song: new customer
 * films never played go first, in the order they were delivered; with an empty queue a random
 * older film plays, never one of the last few.
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { signedStorageUrl } from "@/lib/storage";
import type { OrderRecord } from "@/types/order";
import { genderOf, lookupName } from "@/lib/names";

/** Films just played are not repeated: the last this many (at most half of the pool). */
const NO_REPEAT = 20;
const DONE = new Set(["published", "email_sending", "completed", "email_failed"]);

export interface ConcertPlay { orderId: string; source: "queue" | "random"; startedAt: string }
export interface ConcertLabel { title: string; recipient: string; details: string }

/** Finished, public on YouTube with the customer's consent, film file kept, not held back. */
export function isConcertEligible(order: OrderRecord): boolean {
  const yt = order.youtubeResult;
  return Boolean(
    order.assets?.video16x9
    && DONE.has(order.productionState ?? "")
    && yt?.status === "uploaded" && yt.videoId && (yt.privacyStatus ?? "public") === "public"
    && !order.publishHold
    && (order.createdByAdmin || (order.paymentStatus === "paid" && order.allowPublicDistribution)),
  );
}

const deliveredAt = (o: OrderRecord) => o.emailSentAt ?? o.updatedAt ?? o.createdAt;

/**
 * The next film: the oldest film with the paid "Koncert Życzeń" extra never played, else a
 * random one not among the recent plays. `plays` is newest first; `random` is injectable for tests.
 */
export function pickConcertSong(
  orders: OrderRecord[],
  plays: Pick<ConcertPlay, "orderId">[],
  excluded: Set<string>,
  random: () => number = Math.random,
): { order: OrderRecord; source: ConcertPlay["source"] } | null {
  const pool = orders.filter((o) => isConcertEligible(o) && !excluded.has(o.id));
  if (!pool.length) return null;
  const played = new Set(plays.map((p) => p.orderId));
  const queue = pool.filter((o) => o.concert && !o.createdByAdmin && !played.has(o.id))
    .sort((a, b) => deliveredAt(a).localeCompare(deliveredAt(b)));
  if (queue.length) return { order: queue[0], source: "queue" };

  const recent = new Set(plays.slice(0, Math.min(NO_REPEAT, Math.floor(pool.length / 2))).map((p) => p.orderId));
  const fresh = pool.filter((o) => !recent.has(o.id));
  const from = fresh.length ? fresh : pool;
  return { order: from[Math.floor(random() * from.length)], source: "random" };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Dla Zosi" / "z okazji urodzin · od koleżanek z pracy" and the song title, for the overlay. */
/** "Wiktora", not "Wiktor": the stored form, else the names table, else the name as typed. */
function genitiveOf(order: OrderRecord): string {
  if (order.nameForms?.genitive) return order.nameForms.genitive;
  const known = order.recipientType ? lookupName(order.recipientName, genderOf(order.recipientType))
    : lookupName(order.recipientName, "female") ?? lookupName(order.recipientName, "male");
  return known?.genitive ?? order.recipientName;
}

export function concertLabel(order: OrderRecord): ConcertLabel {
  const lines = order.cardLines;
  const recipient = capital(lines?.recipient ?? `dla ${genitiveOf(order)}`);
  const occasion = lines?.occasion
    ?? (order.occasionType === "urodziny" ? "z okazji urodzin" : order.occasionType === "imieniny" ? "z okazji imienin" : "");
  const details = [occasion, lines?.sender].filter(Boolean).join(" · ");
  return { title: order.lyricsResult?.title ?? "", recipient, details };
}

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji Supabase dla koncertu.");
  return supabase;
}

export async function listConcertPlays(limit = 200): Promise<ConcertPlay[]> {
  const { data, error } = await db().from("concert_plays").select("order_id, source, started_at")
    .order("started_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`Nie udało się pobrać odtworzeń koncertu: ${error.message}`);
  return (data ?? []).map((r) => ({ orderId: r.order_id, source: r.source, startedAt: r.started_at }));
}

/** Every order id ever played (the queue skips them). */
async function playedOrderIds(): Promise<Set<string>> {
  const { data, error } = await db().from("concert_plays").select("order_id");
  if (error) throw new Error(`Nie udało się pobrać odtworzeń koncertu: ${error.message}`);
  return new Set((data ?? []).map((r) => r.order_id as string));
}

export async function listConcertExcluded(): Promise<Set<string>> {
  const { data, error } = await db().from("concert_excluded").select("order_id");
  if (error) throw new Error(`Nie udało się pobrać wykluczeń koncertu: ${error.message}`);
  return new Set((data ?? []).map((r) => r.order_id as string));
}

export async function setConcertExcluded(orderId: string, excluded: boolean): Promise<void> {
  const q = excluded
    ? db().from("concert_excluded").upsert({ order_id: orderId })
    : db().from("concert_excluded").delete().eq("order_id", orderId);
  const { error } = await q;
  if (error) throw new Error(`Nie udało się zmienić wykluczenia: ${error.message}`);
}

export async function requestConcertSkip(): Promise<void> {
  const { error } = await db().from("concert_control").upsert({ id: 1, skip_requested_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się pominąć piosenki: ${error.message}`);
}

/** When the admin paused the concert (null = playing). Before migration 0015: never paused. */
async function pausedAt(): Promise<string | null> {
  const { data, error } = await db().from("concert_control").select("paused_at").eq("id", 1).maybeSingle();
  return error ? null : (data as { paused_at?: string | null } | null)?.paused_at ?? null;
}

export async function setConcertPaused(paused: boolean): Promise<void> {
  const { error } = await db().from("concert_control").upsert({ id: 1, paused_at: paused ? new Date().toISOString() : null });
  if (error) throw new Error(`Nie udało się ${paused ? "zatrzymać" : "wznowić"} koncertu: ${error.message} — czy migracja 0015_concert_pause.sql jest uruchomiona?`);
}

/** Kept in site_settings (migration 0016), so no new column is needed. */
const STOP_KEY = "concert_stop_at";
/** Longest timer the admin can set. */
export const CONCERT_TIMER_MAX_HOURS = 24;

/** When the concert switches itself off (ISO), or null: no timer. */
async function stopAt(): Promise<string | null> {
  const { data, error } = await db().from("site_settings").select("value").eq("key", STOP_KEY).maybeSingle();
  const value = (data as { value?: unknown } | null)?.value;
  return !error && typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

/** Sets the switch-off timer: the stream ends `hours` from now (1–24); null removes the timer. */
export async function setConcertTimer(hours: number | null): Promise<string | null> {
  const at = hours === null ? null : new Date(Date.now() + hours * 3_600_000).toISOString();
  const { error } = await db().from("site_settings").upsert({ key: STOP_KEY, value: at, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się ustawić timera: ${error.message} — czy migracja 0016_site_settings.sql jest uruchomiona?`);
  return at;
}

/** The streamer's heartbeat with the film it plays now; returns the admin's last skip, the pause and the switch-off time. */
export async function concertHeartbeat(playing?: { orderId: string; since: string } | null): Promise<{ skipRequestedAt: string | null; paused: boolean; stopAt: string | null }> {
  const { data, error } = await db().from("concert_control")
    .upsert({
      id: 1,
      heartbeat_at: new Date().toISOString(),
      playing_order_id: playing?.orderId ?? null,
      playing_since: playing?.since ?? null,
    })
    .select("skip_requested_at").single();
  if (error) throw new Error(`Nie udało się zapisać stanu koncertu: ${error.message}`);
  const [paused, stop] = await Promise.all([pausedAt(), stopAt()]);
  return { skipRequestedAt: data?.skip_requested_at ?? null, paused: Boolean(paused), stopAt: stop };
}

export interface ConcertControl {
  skipRequestedAt: string | null;
  heartbeatAt: string | null;
  playingOrderId: string | null;
  playingSince: string | null;
  pausedAt: string | null;
  /** The switch-off timer (ISO), or null. */
  stopAt: string | null;
}

export async function concertControl(): Promise<ConcertControl> {
  const { data, error } = await db().from("concert_control")
    .select("skip_requested_at, heartbeat_at, playing_order_id, playing_since").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Nie udało się pobrać stanu koncertu: ${error.message}`);
  return {
    skipRequestedAt: data?.skip_requested_at ?? null,
    heartbeatAt: data?.heartbeat_at ?? null,
    playingOrderId: data?.playing_order_id ?? null,
    playingSince: data?.playing_since ?? null,
    pausedAt: await pausedAt(),
    stopAt: await stopAt(),
  };
}

export interface ConcertSong extends ConcertLabel {
  orderId: string;
  source: ConcertPlay["source"];
  /** Signed link to the 16:9 film, valid for 3 hours. */
  videoUrl: string;
}

/** Picks the next film, records that it starts, and gives the streamer a link to it. */
export async function nextConcertSong(): Promise<ConcertSong | null> {
  const [orders, recent, everPlayed, excluded] = await Promise.all([
    orderStore.listAllAsync(), listConcertPlays(NO_REPEAT), playedOrderIds(), listConcertExcluded(),
  ]);
  // The queue needs every film ever played; the no-repeat rule only the recent ones.
  const plays = [...recent, ...[...everPlayed].filter((id) => !recent.some((p) => p.orderId === id)).map((orderId) => ({ orderId }))];
  for (let tries = 0; tries < 3; tries++) {
    const pick = pickConcertSong(orders, plays, excluded);
    if (!pick) return null;
    const videoUrl = await signedStorageUrl(pick.order.assets!.video16x9!, 3 * 60 * 60);
    if (!videoUrl) { excluded.add(pick.order.id); continue; } // file gone: try another
    const { error } = await db().from("concert_plays").insert({ order_id: pick.order.id, source: pick.source });
    if (error) throw new Error(`Nie udało się zapisać odtworzenia: ${error.message}`);
    return { orderId: pick.order.id, source: pick.source, videoUrl, ...concertLabel(pick.order) };
  }
  return null;
}
