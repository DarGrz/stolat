import { APP_CONFIG, FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { eligibleForFacebook } from "@/lib/facebook-publication";
import { signedStorageUrl } from "@/lib/storage";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { instagramConfig, publishInstagramReel, type InstagramConfig } from "@/services/facebook/instagram-service";
import type { SocialKind } from "@/lib/facebook-publication";
import {
  facebookConfig,
  type FacebookConfig,
  FacebookPublishError,
  publishFacebookReel,
  publishFacebookVideo,
} from "@/services/facebook/facebook-service";
import type { OrderRecord } from "@/types/order";

export type FacebookKind = SocialKind;
export type FacebookState = "pending" | "uploading" | "submitted" | "failed" | "needs_review";
export interface FacebookPublication {
  order_id: string;
  kind: FacebookKind;
  state: FacebookState;
  video_id: string | null;
  last_error: string | null;
  updated_at: string;
}

type FacebookOrder = Pick<OrderRecord, "paymentStatus" | "allowPublicDistribution" | "facebookConsentVersion" | "productionState" | "assets" | "recipientName" | "youtubeResult" | "youtubeShortResult">;

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji Supabase dla publikacji Facebook.");
  return supabase;
}

async function loadFacebookOrder(orderId: string): Promise<FacebookOrder | null> {
  const { data: row, error: orderError } = await db().from("orders")
    .select("payment_status,allow_public_distribution,facebook_consent_version,recipient_name")
    .eq("id", orderId).maybeSingle();
  if (orderError) throw new Error(`Nie udało się sprawdzić zgody Facebook: ${orderError.message}`);
  if (!row || row.payment_status !== "paid" || !row.allow_public_distribution
    || row.facebook_consent_version !== FACEBOOK_CONSENT_VERSION) return null;

  const { data: production, error: productionError } = await db().from("productions")
    .select("state,parameters_json").eq("order_id", orderId).maybeSingle();
  if (productionError) throw new Error(`Nie udało się sprawdzić plików Facebook: ${productionError.message}`);
  if (!production) return null;
  return {
    paymentStatus: row.payment_status,
    allowPublicDistribution: row.allow_public_distribution,
    facebookConsentVersion: row.facebook_consent_version,
    recipientName: row.recipient_name,
    productionState: production.state,
    assets: production.parameters_json?.assets,
    youtubeResult: production.parameters_json?.youtubeResult,
    youtubeShortResult: production.parameters_json?.youtubeShortResult,
  };
}

async function updateUploading(orderId: string, kind: FacebookKind, values: Partial<FacebookPublication>) {
  const { data, error } = await db().from("facebook_publications")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("order_id", orderId).eq("kind", kind).eq("state", "uploading")
    .select("order_id").maybeSingle();
  if (error || !data) throw new Error(`Nie udało się zapisać stanu publikacji Facebook: ${error?.message ?? "utracono blokadę"}`);
}

/** Configuration for the platform that publishes this kind, or null when it is switched off. */
function platformConfig(kind: FacebookKind) {
  return kind === "instagram" ? instagramConfig() : facebookConfig();
}

export async function publishFacebookOrder(orderId: string, kind: FacebookKind): Promise<void> {
  const config = platformConfig(kind);
  if (!config) return;
  const order = await loadFacebookOrder(orderId);
  if (!order || !eligibleForFacebook(order, kind)) return;

  const { data: claim, error } = await db().from("facebook_publications")
    .update({ state: "uploading", last_error: null, updated_at: new Date().toISOString() })
    .eq("order_id", orderId).eq("kind", kind).eq("state", "pending")
    .select("order_id").maybeSingle();
  if (error) throw new Error(`Nie udało się przejąć publikacji Facebook: ${error.message}`);
  if (!claim) return;

  let publicationStarted = false;
  try {
    const asset = kind === "video" ? order.assets?.video16x9 : order.assets?.short9x16;
    if (!asset) throw new Error("Brak pliku wideo do publikacji.");
    const fileUrl = await signedStorageUrl(asset, 24 * 60 * 60);
    if (!fileUrl) throw new Error("Nie udało się przygotować pliku do publikacji.");
    const title = `Piosenka dla: ${order.recipientName}`;
    const description = `${kind === "video" ? "Spersonalizowana piosenka" : "Fragment piosenki"} dla: ${order.recipientName}. 🎶❤️\n\nZamów własną piosenkę na ${APP_CONFIG.siteUrl}\n\nMuzyka, wokal i obraz zostały wygenerowane z pomocą AI.\n\n#PiosenkaNaPrezent #Życzenia #StoLatCi`;
    publicationStarted = true;
    const saveId = (id: string) => updateUploading(orderId, kind, { video_id: id });
    const videoId = kind === "instagram"
      ? await publishInstagramReel(config as InstagramConfig, { videoUrl: fileUrl, caption: description }, saveId)
      : kind === "video"
        ? await publishFacebookVideo(config as FacebookConfig, { fileUrl, title, description })
        : await publishFacebookReel(config as FacebookConfig, { fileUrl, description }, saveId);
    await updateUploading(orderId, kind, { state: "submitted", video_id: videoId, last_error: null });
  } catch (error) {
    const needsReview = error instanceof FacebookPublishError ? error.needsReview : publicationStarted;
    const message = error instanceof Error ? error.message : "Nieznany błąd publikacji Facebook.";
    console.error(`[facebook] ${orderId} ${kind}: ${message}`);
    await updateUploading(orderId, kind, {
      state: needsReview ? "needs_review" : "failed",
      last_error: message.slice(0, 300),
    });
  }
}

export async function retryFacebookPublication(orderId: string, kind: FacebookKind): Promise<boolean> {
  if (!platformConfig(kind)) {
    throw new Error(kind === "instagram" ? "Publikacja na Instagramie jest wyłączona." : "Publikacja na Facebooku jest wyłączona.");
  }
  const order = await loadFacebookOrder(orderId);
  if (!order || !eligibleForFacebook(order, kind)) return false;
  const { data, error } = await db().from("facebook_publications")
    .update({ state: "pending", last_error: null, video_id: null, updated_at: new Date().toISOString() })
    .eq("order_id", orderId).eq("kind", kind).in("state", ["pending", "failed"])
    .select("order_id").maybeSingle();
  if (error) throw new Error(`Nie udało się wznowić publikacji Facebook: ${error.message}`);
  return Boolean(data);
}

export async function markStaleFacebookPublications(): Promise<void> {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { error } = await db().from("facebook_publications")
    .update({
      state: "needs_review",
      last_error: "Przerwana publikacja: sprawdź Facebook/Instagram przed ponowną próbą.",
      updated_at: new Date().toISOString(),
    })
    .eq("state", "uploading").lt("updated_at", cutoff);
  if (error) throw new Error(`Nie udało się sprawdzić przerwanych publikacji Facebook: ${error.message}`);
}

export async function facebookPublicationsForOrders(orderIds: string[]): Promise<FacebookPublication[]> {
  if (!orderIds.length) return [];
  if (!getSupabaseAdmin() && process.env.NODE_ENV !== "production") return [];
  const { data, error } = await db().from("facebook_publications")
    .select("order_id,kind,state,video_id,last_error,updated_at").in("order_id", orderIds);
  if (error) throw new Error(`Nie udało się pobrać statusów Facebook: ${error.message}`);
  return data as FacebookPublication[];
}
