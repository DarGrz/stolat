import { facebookPublicationsForOrders } from "@/workflows/production/facebook";

/** Link to the full film on our Facebook page, once Facebook accepted it (otherwise null). */
export async function facebookFilmUrl(orderId: string): Promise<string | null> {
  try {
    const [pub] = (await facebookPublicationsForOrders([orderId])).filter((p) => p.kind === "video" && p.state === "submitted" && p.video_id);
    return pub ? `https://www.facebook.com/watch/?v=${encodeURIComponent(pub.video_id!)}` : null;
  } catch (err) {
    console.error(`[facebook] ${orderId} film link lookup failed:`, err instanceof Error ? err.message : err);
    return null;
  }
}
