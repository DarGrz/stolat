import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { deleteGraphObject } from "@/services/facebook/facebook-service";
import { deleteYouTubeVideo } from "@/services/youtube/youtube-service";
import { deletePostForMePost, postForMeKey } from "@/services/postforme/postforme-service";
import type { OrderRecord } from "@/types/order";

const LABELS = { video: "Facebook (film)", reel: "Facebook (Reel)", instagram: "Instagram", tiktok: "TikTok" } as const;

/**
 * Admin "Usuń publikację": deletes the film and the Short from YouTube and the posts from
 * Facebook and Instagram, and switches publishing off for the order so nothing puts them
 * back. The customer keeps their own file and order page. Returns what was removed and
 * what failed; a failed removal can be tried again. TikTok's API cannot delete a video: the post
 * goes from Post for Me, and an error asks to remove the video in the TikTok app.
 */
export async function unpublishOrder(order: OrderRecord): Promise<{ removed: string[]; errors: string[]; keptKinds: string[] }> {
  const removed: string[] = [];
  const errors: string[] = [];
  /** Facebook/Instagram entries left in the queue because their removal failed. */
  const keptKinds: string[] = [];

  // Publishing off first, so the runner does not upload anything while we delete.
  order.allowPublicDistribution = false;
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);

  for (const [label, key] of [["YouTube (film)", "youtubeResult"], ["YouTube (Short)", "youtubeShortResult"]] as const) {
    const videoId = order[key]?.videoId;
    if (!videoId) continue;
    const result = await deleteYouTubeVideo(videoId);
    if (result.ok) {
      removed.push(label);
      order[key] = undefined;
    } else errors.push(`${label}: ${result.error}`);
  }

  const db = getSupabaseAdmin();
  if (!db) errors.push("Facebook/Instagram: brak połączenia z bazą.");
  else {
    const { data: rows, error } = await db.from("facebook_publications").select("kind,state,video_id").eq("order_id", order.id);
    if (error) errors.push(`Facebook/Instagram: ${error.message}`);
    for (const row of rows ?? []) {
      const kind = row.kind as keyof typeof LABELS;
      const label = LABELS[kind] ?? row.kind;
      if (row.video_id && kind === "tiktok") {
        const key = postForMeKey();
        const result = key ? await deletePostForMePost(key, row.video_id) : { ok: false, error: "brak POSTFORME_API_KEY." };
        if (!result.ok) {
          errors.push(`${label}: ${result.error}`);
          keptKinds.push(row.kind);
          continue;
        }
        if (row.state === "submitted") errors.push("TikTok: API TikToka nie usuwa filmów — usuń go ręcznie w aplikacji TikTok (profil StoLatCi).");
        else removed.push(label);
      } else if (row.video_id) {
        const token = (kind === "instagram" ? process.env.INSTAGRAM_ACCESS_TOKEN || process.env.FACEBOOK_PAGE_ACCESS_TOKEN : process.env.FACEBOOK_PAGE_ACCESS_TOKEN)?.trim();
        const result = token ? await deleteGraphObject(token, row.video_id, kind === "instagram" ? "Instagram" : "Facebook") : { ok: false, error: "brak tokenu." };
        if (!result.ok) {
          errors.push(`${label}: ${result.error}`);
          keptKinds.push(row.kind);
          continue;
        }
        removed.push(label);
      }
      // The queue entry goes too, so it is never published again.
      const { error: deleteError } = await db.from("facebook_publications").delete().eq("order_id", order.id).eq("kind", row.kind);
      if (deleteError) {
        errors.push(`${label}: ${deleteError.message}`);
        keptKinds.push(row.kind);
      }
    }
  }

  if (!errors.length) order.unpublishedAt = new Date().toISOString();
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);
  return { removed, errors, keptKinds };
}
