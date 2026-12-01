import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";

/**
 * Deletes an order's media files (buckets "video" and "audio", folder = order id) 10 days
 * after the film was delivered by e-mail, as promised in the terms and privacy policy.
 * The order record, invoices and the YouTube / Facebook links stay. An order still waiting
 * for its YouTube upload keeps its files a while longer (the upload needs them), at most 30 days.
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

  let eligibleOrders = 0;
  let deletedObjects = 0;
  for (const { order_id: orderId } of data as Array<{ order_id: string }>) {
    const order = await orderStore.findByIdAsync(orderId);
    if (!order?.emailSentAt) continue;
    const age = now.getTime() - new Date(order.emailSentAt).getTime();
    const youtubePending = order.allowPublicDistribution && !order.youtubeResult?.videoId;
    if (youtubePending && age < MAX_RETENTION_DAYS * DAY) continue;

    for (const bucket of BUCKETS) {
      const { data: files, error: listError } = await supabase.storage.from(bucket).list(orderId, { limit: 1000 });
      if (listError) throw new Error(`Nie udało się wylistować plików ${bucket}/${orderId}: ${listError.message}`);
      const paths = (files ?? []).filter((f) => f.id).map((f) => `${orderId}/${f.name}`);
      if (!paths.length) continue;
      const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
      if (removeError) throw new Error(`Nie udało się usunąć plików ${bucket}/${orderId}: ${removeError.message}`);
      deletedObjects += paths.length;
    }

    // The order page then shows no download links instead of broken ones.
    order.assets = {};
    order.assetsPurgedAt = checkedAt;
    await orderStore.saveAsync(order);
    eligibleOrders++;
  }
  return { retentionDays: RETENTION_DAYS, checkedAt, eligibleOrders, deletedObjects, mode: "supabase" };
}
