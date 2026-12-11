import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { aiConfigForOrder } from "@/lib/ai-config/store";
import { orderStore } from "@/lib/orders-store";
import { uploadToStorage } from "@/lib/storage";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { OrderRecord } from "@/types/order";
import { alternateTrack } from "@/lib/song-versions";
import { addCost } from "@/lib/costs";
import { OWN_CARD_BEFORE_PAYMENT } from "@/lib/config";
import { lyricsAndMusic, musicReady, producePhotoCard, producePreviewCard, type Persist } from "./pipeline";

const execFileAsync = promisify(execFile);

/**
 * The song before payment: right after the form is sent the runner writes the lyrics and orders
 * the music (the whole song, about 0.35 zł), then cuts the first 30 seconds with a fade-out.
 * The customer hears it on the order page and in the payment reminder. Songs always open with
 * the chorus, which carries the name. After payment the film is made with this same song
 * (markOrderPaid starts production after the music step). The expensive film waits for payment.
 */

export const PREVIEW_SECONDS = 30;
const FADE_SECONDS = 3;
/** Orders this old or newer get a preview (the reminder goes out within 24 hours). */
const WITHIN_MS = 24 * 60 * 60 * 1000;
/** Unpaid previews per IP address a day: nobody collects free songs. */
export const MAX_PER_IP = 3;
const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 5 * 60 * 1000;

class PaidMeanwhile extends Error {}

/**
 * Saves the preview's work (production details only, never the order row with its payment),
 * and only while the production has not started: after a payment the pipeline owns the order.
 */
const carefulPersist: Persist = async (order) => {
  order.updatedAt = new Date().toISOString();
  if (!(await orderStore.savePreviewAsync(order))) throw new PaidMeanwhile();
};

/** Why an order gets no preview, or null when it should get one. */
export function previewSkipReason(order: Pick<OrderRecord, "paymentStatus" | "createdByAdmin" | "createdAt" | "visitor" | "id">, others: Array<Pick<OrderRecord, "id" | "visitor" | "musicJob">>, now = Date.now()): string | null {
  if (order.paymentStatus !== "pending" || order.createdByAdmin) return "nie czeka na płatność";
  if (now - Date.parse(order.createdAt) > WITHIN_MS) return "za stare";
  const ip = order.visitor?.ip;
  // Our own addresses (PREVIEW_UNLIMITED_IPS, comma-separated) test without the limit, and so do
  // orders from a local dev server (loopback: every local test shares the one address).
  const unlimited = ["::1", "127.0.0.1", "::ffff:127.0.0.1",
    ...(process.env.PREVIEW_UNLIMITED_IPS ?? "").split(",").map((v) => v.trim()).filter(Boolean)];
  if (ip && !unlimited.includes(ip) && others.filter((o) => o.id !== order.id && o.visitor?.ip === ip && o.musicJob).length >= MAX_PER_IP) {
    return `limit ${MAX_PER_IP} fragmentów z jednego adresu IP`;
  }
  return null;
}

/** First 30 s with a fade-out, MP3. */
async function cutPreview(audio: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "slc-preview-"));
  try {
    const input = path.join(dir, "song.mp3");
    const output = path.join(dir, "preview.mp3");
    await writeFile(input, audio);
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error", "-i", input, "-t", String(PREVIEW_SECONDS), "-map", "0:a:0",
      "-af", `afade=t=out:st=${PREVIEW_SECONDS - FADE_SECONDS}:d=${FADE_SECONDS}`,
      "-c:a", "libmp3lame", "-b:a", "128k", output,
    ]);
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Nie udało się pobrać piosenki (HTTP ${res.status}).`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * After the first clip: the clip of the second version, so the customer can pick the one they
 * like. Never stops the order: without it the page simply offers one version.
 */
async function addAlternateClip(order: OrderRecord): Promise<void> {
  const alt = alternateTrack(order.musicJob);
  if (alt === null) return;
  try {
    const clip = await cutPreview(await download(order.musicJob!.tracks![alt].audioUrl));
    const audioPreviewAlt = await uploadToStorage(`audio/${order.id}/preview-2.mp3`, clip, "audio/mpeg");
    // Fresh copy: the page may have saved the customer's listening meanwhile.
    const fresh = (await orderStore.findByIdAsync(order.id)) ?? order;
    if (!fresh.assets?.audioPreview || fresh.paymentStatus !== "pending") return;
    fresh.assets = { ...fresh.assets, audioPreviewAlt };
    fresh.songPreview = { ...fresh.songPreview, versions: [order.musicJob!.selectedTrackIndex ?? 0, alt] };
    await carefulPersist(fresh);
    console.log(`[preview] ${order.id}: druga wersja gotowa`);
  } catch (e) {
    if (e instanceof PaidMeanwhile) return;
    console.error(`[preview] ${order.id}: druga wersja:`, e instanceof Error ? e.message : e);
  }
}

/** One order, one step: start the song, or (when the music is ready) make the clip. */
async function advancePreview(order: OrderRecord): Promise<void> {
  if (!order.musicJob) {
    const cfg = await aiConfigForOrder(order);
    order.songPreview = { ...order.songPreview, startedAt: new Date().toISOString() };
    const patch = await lyricsAndMusic(order, cfg, carefulPersist);
    Object.assign(order, patch, { lastError: undefined });
    await carefulPersist(order);
    console.log(`[preview] ${order.id}: piosenka zamówiona`);
    return;
  }
  const ready = await musicReady(order, carefulPersist).catch(async (e: unknown) => {
    if (e instanceof PaidMeanwhile) throw e;
    // The music failed: the next attempt orders it again (the lyrics stay).
    order.musicJob = undefined;
    await carefulPersist(order);
    throw e;
  });
  if (!ready) return;
  const url = order.musicJob.audioUrl;
  if (!url) throw new Error("Brak pliku piosenki.");
  const song = await download(url);
  const clip = await cutPreview(song);
  // The provider's file is temporary: keep the whole song for the admin (the same path the
  // pipeline copies it to after payment), and the clip where the renderer later writes its own.
  const [sourceAudio, audioPreview] = await Promise.all([
    uploadToStorage(`audio/${order.id}/source.mp3`, song, "audio/mpeg"),
    uploadToStorage(`audio/${order.id}/preview.mp3`, clip, "audio/mpeg"),
  ]);
  // The card is drawn beside the song and may have been saved meanwhile: keep it.
  const fresh = await orderStore.findByIdAsync(order.id).catch(() => undefined);
  const card = fresh?.assets
    ? { photoCard: fresh.assets.photoCard, previewCard: fresh.assets.previewCard, previewCardWithoutPerformers: fresh.assets.previewCardWithoutPerformers }
    : {};
  order.assets = { ...order.assets, ...Object.fromEntries(Object.entries(card).filter(([, v]) => v !== undefined)), sourceAudio, audioPreview };
  if (fresh?.cardLines && !order.cardLines) order.cardLines = fresh.cardLines;
  if (fresh?.costs && (fresh.costs.items.length > (order.costs?.items.length ?? 0))) order.costs = fresh.costs;
  await carefulPersist(order);
  console.log(`[preview] ${order.id}: fragment gotowy`);
  await addAlternateClip(order);
}

/** Cards being drawn (about a minute each): one at a time per order, beside the songs. */
const cardsInFlight = new Set<string>();
const PHOTO_CARD_TRIES = 2;
const CARD_TRIES = 2;

/** An order without a photo whose own card should be drawn before payment. */
export function wantsPreviewCard(order: Pick<OrderRecord, "photo" | "freeSong" | "assets" | "songPreview">): boolean {
  return OWN_CARD_BEFORE_PAYMENT && !order.photo && !order.freeSong && !order.assets?.previewCard && (order.songPreview?.cardAttempts ?? 0) < CARD_TRIES;
}

/**
 * The customer's own card (with the name, occasion and dedication, the same card production
 * makes), shown still on the order page instead of the demo film. Beside the song, never waits
 * for it; after two failures the page keeps the demo film and production makes the card.
 */
function startPreviewCard(order: OrderRecord): void {
  cardsInFlight.add(order.id);
  void (async () => {
    try {
      const cfg = await aiConfigForOrder(order);
      const work: OrderRecord = { ...order, costs: undefined, graphicRejections: undefined };
      const { image, withPerformers } = await producePreviewCard(work, cfg);
      const previewCard = await uploadToStorage(`video/${order.id}/preview-card.png`, image, "image/png");
      const fresh = (await orderStore.findByIdAsync(order.id)) ?? order;
      if (fresh.paymentStatus !== "pending") return;
      fresh.assets = { ...fresh.assets, previewCard, previewCardWithoutPerformers: Boolean(order.performance) && !withPerformers };
      if (work.cardLines && !fresh.cardLines) fresh.cardLines = work.cardLines;
      for (const item of work.costs?.items ?? []) addCost(fresh, item);
      await carefulPersist(fresh);
      console.log(`[preview] ${order.id}: karta gotowa`);
    } catch (e) {
      if (e instanceof PaidMeanwhile) return;
      console.error(`[preview] ${order.id}: karta:`, e instanceof Error ? e.message : e);
      const fresh = await orderStore.findByIdAsync(order.id).catch(() => undefined);
      if (fresh && fresh.paymentStatus === "pending") {
        fresh.songPreview = { ...fresh.songPreview, cardAttempts: (fresh.songPreview?.cardAttempts ?? 0) + 1 };
        await carefulPersist(fresh).catch(() => undefined);
      }
    } finally {
      cardsInFlight.delete(order.id);
    }
  })();
}

/**
 * "Karta ze zdjęcia": the card with the recipient's face, made right away so the order page
 * shows it next to the song (the strongest reason to pay). Runs beside the song, never waits
 * for it; a failure leaves the page without it, and production makes the card after payment.
 */
function startPhotoCard(order: OrderRecord): void {
  cardsInFlight.add(order.id);
  void (async () => {
    try {
      const cfg = await aiConfigForOrder(order);
      // Its own copy: the song's step saves the same order meanwhile.
      const work: OrderRecord = { ...order, costs: undefined, graphicRejections: undefined };
      const card = await producePhotoCard(work, cfg);
      const photoCard = await uploadToStorage(`video/${order.id}/photo-card.png`, card, "image/png");
      const fresh = (await orderStore.findByIdAsync(order.id)) ?? order;
      if (fresh.paymentStatus !== "pending") return;
      fresh.assets = { ...fresh.assets, photoCard };
      for (const item of work.costs?.items ?? []) addCost(fresh, item);
      await carefulPersist(fresh);
      console.log(`[preview] ${order.id}: karta ze zdjęciem gotowa`);
    } catch (e) {
      if (e instanceof PaidMeanwhile) return;
      console.error(`[preview] ${order.id}: karta ze zdjęciem:`, e instanceof Error ? e.message : e);
      const fresh = await orderStore.findByIdAsync(order.id).catch(() => undefined);
      if (fresh?.photo && fresh.paymentStatus === "pending") {
        fresh.photo = { ...fresh.photo, cardAttempts: (fresh.photo.cardAttempts ?? 0) + 1 };
        await carefulPersist(fresh).catch(() => undefined);
      }
    } finally {
      cardsInFlight.delete(order.id);
    }
  })();
}

let busy = false;

/** Called by the runner every 10 s: unpaid orders of the last day that need a step. */
export async function runSongPreviews(now = Date.now()): Promise<void> {
  if (busy || process.env.SONG_PREVIEW === "false") return;
  busy = true;
  try {
    if (!getSupabaseAdmin()) return;
    // One read for all of them: loading each order on its own (three queries apiece, every
    // 10 s) choked the database on 2026-12-10.
    const orders = await orderStore.listAwaitingPaymentSinceAsync(new Date(now - WITHIN_MS).toISOString(), 60);

    for (const order of orders) {
      if (cardsInFlight.has(order.id) || order.songPreview?.skipped || previewSkipReason(order, orders, now)) continue;
      if (order.photo?.recipient && !order.assets?.photoCard && (order.photo.cardAttempts ?? 0) < PHOTO_CARD_TRIES) startPhotoCard(order);
      else if (wantsPreviewCard(order)) startPreviewCard(order);
    }
    for (const order of orders) {
      const p = order.songPreview;
      if (order.assets?.audioPreview || p?.skipped || (p?.attempts ?? 0) >= MAX_ATTEMPTS) continue;
      if (p?.failedAt && now - Date.parse(p.failedAt) < RETRY_AFTER_MS) continue;
      if (!order.musicJob) {
        const reason = previewSkipReason(order, orders, now);
        if (reason) {
          if (reason !== "nie czeka na płatność") {
            order.songPreview = { ...p, skipped: reason };
            await carefulPersist(order).catch(() => undefined);
          }
          continue;
        }
      }
      try {
        await advancePreview(order);
      } catch (e) {
        if (e instanceof PaidMeanwhile) continue; // the production pipeline takes over
        const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        console.error(`[preview] ${order.id}:`, message);
        order.songPreview = { ...order.songPreview, failedAt: new Date().toISOString(), error: message, attempts: (p?.attempts ?? 0) + 1 };
        await carefulPersist(order).catch(() => undefined);
      }
    }
  } finally {
    busy = false;
  }
}
