import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

type FacebookOrder = Pick<OrderRecord, "paymentStatus" | "allowPublicDistribution" | "facebookConsentVersion" | "productionState" | "assets" | "youtubeResult" | "youtubeShortResult">;

export function eligibleForFacebook(order: FacebookOrder, kind: "video" | "reel"): boolean {
  const youtube = kind === "video" ? order.youtubeResult : order.youtubeShortResult;
  return order.paymentStatus === "paid"
    && order.allowPublicDistribution
    && order.facebookConsentVersion === FACEBOOK_CONSENT_VERSION
    && ["published", "email_sending", "completed"].includes(order.productionState ?? "")
    && order.youtubeResult?.status === "uploaded"
    && Boolean(order.youtubeResult.videoId)
    && youtube?.status === "uploaded"
    && Boolean(youtube.videoId)
    && Boolean(kind === "video" ? order.assets?.video16x9 : order.assets?.short9x16);
}
