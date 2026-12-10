import { orderStore } from "@/lib/orders-store";
import { cleanupExpiredOrderAssets } from "@/workflows/reconciliation/cleanup-expired-assets";
import { planNamedayFilms, startDueSeriesFilm } from "@/lib/film-series";
import {
  STALE_MS,
  isInProgressState,
  postInternal,
  retryYouTubeUploads,
  runProductionSteps,
} from "@/workflows/production/pipeline";

/**
 * Production runner: a long-running worker (Railway) that polls the production queue —
 * the `productions` table — and runs due steps. No serverless time limits and no HTTP
 * hand-offs between steps; every step is still claimed atomically in the database, so
 * several runners can work side by side.
 */

export interface QueueEntry {
  orderId: string;
  state: string;
  updatedAt: string;
}

export interface RunnerOptions {
  /** Orders produced at the same time by this runner. */
  concurrency: number;
  /** How often the queue is read. */
  pollMs: number;
  /** How often an order waiting for its music asks the music provider again. */
  musicPollMs: number;
}

/**
 * Picks the orders to start now, oldest first: skips orders already running here, steps
 * running elsewhere (unless stale — then advanceProduction recovers them) and music
 * checks made too recently.
 */
export function pickRunnable(
  queue: QueueEntry[],
  inFlight: ReadonlySet<string>,
  lastMusicCheck: ReadonlyMap<string, number>,
  options: Pick<RunnerOptions, "concurrency" | "musicPollMs">,
  now = Date.now(),
): QueueEntry[] {
  const free = options.concurrency - inFlight.size;
  if (free <= 0) return [];
  return queue
    .filter((entry) => {
      if (inFlight.has(entry.orderId)) return false;
      if (isInProgressState(entry.state)) return now - new Date(entry.updatedAt).getTime() > STALE_MS;
      // lyrics_ready: a free song waiting for the admin's approval is asked again only this often.
      if (entry.state === "audio_review" || entry.state === "lyrics_ready") return now - (lastMusicCheck.get(entry.orderId) ?? 0) >= options.musicPollMs;
      return true;
    })
    .slice(0, free);
}

const YOUTUBE_RETRY_EVERY_MS = 10 * 60 * 1000;
/** Media files of delivered orders are deleted after 10 days; checked a few times a day. */
const CLEANUP_EVERY_MS = 6 * 60 * 60 * 1000;
/** Unfinished payments: the site (which can send e-mail) is asked to send reminders. */
const REMINDERS_EVERY_MS = 5 * 60 * 1000;
/** Planned films of the series ("Seria filmów") whose time has come. */
const SERIES_EVERY_MS = 60 * 1000;
/** "Dziś imieniny" posts: cards made from 4:00, each published at its time. */
const NAMEDAY_EVERY_MS = 60 * 1000;
/** "Piosenki dnia": three short songs a day, each started about two hours before its time. */
const DAILY_SONGS_EVERY_MS = 60 * 1000;
/** Songs of unpaid orders (the 30 s preview before payment): often, as the customer waits on the page. */
const PREVIEW_EVERY_MS = 10 * 1000;

export function startRunner(options: RunnerOptions): { stop: () => Promise<void> } {
  const inFlight = new Set<string>();
  const running = new Set<Promise<void>>();
  const lastMusicCheck = new Map<string, number>();
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let lastYouTubeRetry = 0;
  // First cleanup a few minutes after start, not during a deploy.
  let lastCleanup = Date.now() - CLEANUP_EVERY_MS + 5 * 60 * 1000;
  let lastHeartbeat = 0;
  let lastReminders = 0;
  let lastSeries = 0;
  let seriesMissing = false;
  let lastNameday = 0;
  let lastPreview = 0;
  let lastDailySongs = 0;

  const track = (work: Promise<void>) => {
    running.add(work);
    void work.finally(() => running.delete(work));
  };

  const run = (entry: QueueEntry) => {
    inFlight.add(entry.orderId);
    if (entry.state === "audio_review" || entry.state === "lyrics_ready") lastMusicCheck.set(entry.orderId, Date.now());
    track((async () => {
      try {
        // No deadline: a long-running process can finish every step that is due.
        await runProductionSteps(entry.orderId, Number.POSITIVE_INFINITY);
      } catch (err) {
        console.error(`[runner] ${entry.orderId} failed:`, err);
      } finally {
        inFlight.delete(entry.orderId);
      }
    })());
  };

  const tick = async () => {
    if (stopped) return;
    try {
      const queue = await orderStore.listQueuedProductions();
      for (const entry of pickRunnable(queue, inFlight, lastMusicCheck, options)) run(entry);
      for (const id of lastMusicCheck.keys()) if (!queue.some((e) => e.orderId === id)) lastMusicCheck.delete(id);

      if (Date.now() - lastYouTubeRetry > YOUTUBE_RETRY_EVERY_MS) {
        lastYouTubeRetry = Date.now();
        track(retryYouTubeUploads(2).then(() => undefined).catch((err) => console.error("[runner] YouTube retry failed:", err)));
      }
      if (Date.now() - lastCleanup > CLEANUP_EVERY_MS) {
        lastCleanup = Date.now();
        track(cleanupExpiredOrderAssets()
          .then((s) => { if (s.eligibleOrders) console.log(`[runner] cleanup: ${s.eligibleOrders} orders, ${s.deletedObjects} files deleted`); })
          .catch((err) => console.error("[runner] cleanup failed:", err)));
      }
      if (Date.now() - lastReminders > REMINDERS_EVERY_MS) {
        lastReminders = Date.now();
        track(postInternal("/api/production/payment-reminders", {}, AbortSignal.timeout(60_000))
          .then(async (r) => {
            const body = (await r.json().catch(() => ({}))) as { sent?: number; error?: string };
            if (!r.ok) console.error("[runner] payment reminders failed:", r.status, body.error ?? "");
            else if (body.sent) console.log(`[runner] payment reminders sent: ${body.sent}`);
          })
          .catch((err) => console.error("[runner] payment reminders failed:", err)));
      }
      if (!seriesMissing && Date.now() - lastSeries > SERIES_EVERY_MS) {
        lastSeries = Date.now();
        track(planNamedayFilms()
          .then((items) => { for (const i of items) console.log(`[runner] name-day film planned: ${i.recipientName} ${i.scheduledFor}`); })
          .catch((err: unknown) => console.error("[runner] name-day films planning failed:", err)));
        track(startDueSeriesFilm()
          .then((item) => { if (item) console.log(`[runner] series film started: ${item.recipientName} (${item.orderId})`); })
          .catch((err: unknown) => {
            // Without migration 0014 the series is simply off.
            if (/film_series_items/.test(String(err))) { seriesMissing = true; console.warn("[runner] film series off (no table film_series_items)"); }
            else console.error("[runner] series film failed:", err);
          }));
      }
      if (Date.now() - lastNameday > NAMEDAY_EVERY_MS) {
        lastNameday = Date.now();
        // Loaded on demand: the card renderer brings native modules (resvg, sharp).
        track(import("@/lib/nameday-posts/runner")
          .then((m) => m.runNamedayPosts())
          .catch((err) => console.error("[runner] nameday posts failed:", err)));
      }
      if (Date.now() - lastDailySongs > DAILY_SONGS_EVERY_MS) {
        lastDailySongs = Date.now();
        track(import("@/lib/daily-songs/runner")
          .then((m) => m.runDailySongs())
          .catch((err) => console.error("[runner] daily songs failed:", err)));
      }
      if (Date.now() - lastPreview > PREVIEW_EVERY_MS) {
        lastPreview = Date.now();
        track(import("@/workflows/production/song-preview")
          .then((m) => m.runSongPreviews())
          .catch((err) => console.error("[runner] song previews failed:", err)));
      }
      if (Date.now() - lastHeartbeat > 60_000) {
        lastHeartbeat = Date.now();
        console.log(`[runner] alive — queue ${queue.length}, running ${inFlight.size}/${options.concurrency}`);
      }
    } catch (err) {
      console.error("[runner] queue read failed:", err);
    } finally {
      if (!stopped) timer = setTimeout(tick, options.pollMs);
    }
  };

  void tick();

  return {
    /** Stops polling and waits (up to 25 s) for the running steps; unfinished ones are recovered later. */
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      await Promise.race([Promise.allSettled([...running]), new Promise((r) => setTimeout(r, 25_000))]);
    },
  };
}
