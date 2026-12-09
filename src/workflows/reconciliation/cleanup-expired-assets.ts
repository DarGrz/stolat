import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { isConcertEligible, listConcertExcluded } from "@/lib/concert";
import { UPLOAD_TTL_MS } from "@/lib/photo-card";

/**
 * Deletes an order's media files (buckets "video" and "audio", folder = order id) 10 days
 * after the film was delivered by e-mail, as promised in the terms and privacy policy.
 * The order record, invoices and the YouTube / Facebook links stay. An order still waiting
 * for its YouTube upload keeps its files a while longer (the upload needs them), at most 30 days.
 * A film published on YouTube with the customer's consent keeps its 16:9 file for the
 * "Koncert życzeń" live stream, until the admin takes it off the concert.
 */

export const RETENTION_DAYS = 10;
const MAX_RETENTION_DAYS = 30;
const BUCKETS = ["video", "audio"] as const;
const DAY = 24 * 60 * 60 * 1000;

export interface PurgeSummary {
  retentionDays: number;
  checkedAt: string;
  eligibleOrders: number;
  deletedObjects: number;
  mode: "supabase" | "dry_run";
}

export async function cleanupExpiredOrderAssets(now = new Date(), limit = 50): Promise<PurgeSummary> {
  const supabase = getSupabaseAdmin();
  const checkedAt = now.toISOString();
  if (!supabase) return { retentionDays: RETENTION_DAYS, checkedAt, eligibleOrders: 0, deletedObjects: 0, mode: "dry_run" };

  const cutoff = new Date(now.getTime() - RETENTION_DAYS * DAY).toISOString();
  const { data, error } = await supabase
    .from("productions")
    .select("order_id")
    .eq("state", "completed")
    .lt("parameters_json->>emailSentAt", cutoff)
    .is("parameters_json->>assetsPurgedAt", null)
    .limit(limit);
  if (error) throw new Error(`Nie udało się pobrać zamówień do sprzątania: ${error.message}`);

  // The concert tables may not exist yet (migration 0013): then nothing is kept.
  const concertExcluded = await listConcertExcluded().catch(() => null);
  let eligibleOrders = 0;
  let deletedObjects = 0;
  for (const { order_id: orderId } of data as Array<{ order_id: string }>) {
    const order = await orderStore.findByIdAsync(orderId);
    if (!order?.emailSentAt) continue;
    const age = now.getTime() - new Date(order.emailSentAt).getTime();
    const youtubePending = order.allowPublicDistribution && !order.youtubeResult?.videoId;
    if (youtubePending && age < MAX_RETENTION_DAYS * DAY) continue;

    const keep = concertExcluded && isConcertEligible(order) && !concertExcluded.has(order.id) ? order.assets!.video16x9! : null;
    for (const bucket of BUCKETS) {
      const { data: files, error: listError } = await supabase.storage.from(bucket).list(orderId, { limit: 1000 });
      if (listError) throw new Error(`Nie udało się wylistować plików ${bucket}/${orderId}: ${listError.message}`);
      const paths = (files ?? []).filter((f) => f.id).map((f) => `${orderId}/${f.name}`)
        .filter((path) => `${bucket}/${path}` !== keep);
      if (!paths.length) continue;
      const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
      if (removeError) throw new Error(`Nie udało się usunąć plików ${bucket}/${orderId}: ${removeError.message}`);
      deletedObjects += paths.length;
    }

    // The order page then shows no download links instead of broken ones.
    order.assets = keep ? { video16x9: keep } : {};
    // The customer's photos lived in the same folder ("Karta ze zdjęcia").
    if (order.photo) order.photo = { ...order.photo, recipient: undefined, self: undefined, deletedAt: checkedAt };
    order.assetsPurgedAt = checkedAt;
    await orderStore.saveAsync(order);
    eligibleOrders++;
  }
  deletedObjects += await dropConcertFilms(concertExcluded);
  deletedObjects += await dropOldPhotoUploads(now);
  return { retentionDays: RETENTION_DAYS, checkedAt, eligibleOrders, deletedObjects, mode: "supabase" };
}

/** Kept concert films that were taken off the concert (or are no longer public) are deleted. */
async function dropConcertFilms(excluded: Set<string> | null): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !excluded) return 0;
  const { data, error } = await supabase
    .from("productions")
    .select("order_id")
    .not("parameters_json->>assetsPurgedAt", "is", null)
    .not("parameters_json->assets->>video16x9", "is", null)
    .limit(200);
  if (error) throw new Error(`Nie udało się pobrać filmów koncertu: ${error.message}`);
  let deleted = 0;
  for (const { order_id: orderId } of data as Array<{ order_id: string }>) {
    const order = await orderStore.findByIdAsync(orderId);
    const path = order?.assets?.video16x9;
    if (!order || !path || (isConcertEligible(order) && !excluded.has(order.id))) continue;
    const [bucket, ...rest] = path.split("/");
    const { error: removeError } = await supabase.storage.from(bucket).remove([rest.join("/")]);
    if (removeError) throw new Error(`Nie udało się usunąć filmu ${path}: ${removeError.message}`);
    order.assets = {};
    await orderStore.saveAsync(order);
    deleted++;
  }
  return deleted;
}

/** Photos uploaded in the form but not used by an order within a day ("Karta ze zdjęcia"). */
async function dropOldPhotoUploads(now: Date): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data, error } = await supabase.storage.from("video").list("photo-uploads", { limit: 1000, sortBy: { column: "created_at", order: "asc" } });
  if (error) throw new Error(`Nie udało się wylistować zdjęć: ${error.message}`);
  const old = (data ?? []).filter((f) => f.id && f.created_at && now.getTime() - Date.parse(f.created_at) > UPLOAD_TTL_MS)
    .map((f) => `photo-uploads/${f.name}`);
  if (!old.length) return 0;
  const { error: removeError } = await supabase.storage.from("video").remove(old);
  if (removeError) throw new Error(`Nie udało się usunąć starych zdjęć: ${removeError.message}`);
  return old.length;
}
