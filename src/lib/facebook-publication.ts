import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

type FacebookOrder = Pick<OrderRecord, "paymentStatus" | "allowPublicDistribution" | "facebookConsentVersion" | "productionState" | "assets" | "youtubeResult" | "youtubeShortResult">;

/** "video" = full film on the Facebook Page, "reel" = Short as a Facebook Reel, "instagram" = Short as an Instagram Reel. */
export type SocialKind = "video" | "reel" | "instagram";
export const SOCIAL_KINDS: readonly SocialKind[] = ["video", "reel", "instagram"];

export function eligibleForFacebook(order: FacebookOrder, kind: SocialKind): boolean {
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

/** "Siostra Ewelina" → "SiostraEwelina": a name as a hashtag (letters and digits only). */
function nameTag(name: string): string {
  return name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase("pl") + w.slice(1)).join("");
}

/**
 * The post text. Instagram has no clickable links in captions ("link w bio") and lives on
 * hashtags: the occasion, gift ideas and the name; Facebook keeps the short text with the link.
 */
export function socialCaption(kind: SocialKind, recipientName: string, occasion: string | null | undefined, siteUrl: string): string {
  const what = kind === "video" ? "Spersonalizowana piosenka" : "Fragment piosenki";
  const ai = "Muzyka, wokal i obraz zostały wygenerowane z pomocą AI.";
  if (kind !== "instagram") {
    return `${what} dla: ${recipientName}. 🎶❤️\n\nZamów własną piosenkę na ${siteUrl}\n\n${ai}\n\n#PiosenkaNaPrezent #Życzenia #StoLatCi`;
  }
  const occasionTags = occasion === "imieniny"
    ? ["#Imieniny", "#ŻyczeniaImieninowe", "#PrezentNaImieniny"]
    : occasion === "urodziny"
      ? ["#Urodziny", "#PiosenkaUrodzinowa", "#ŻyczeniaUrodzinowe", "#PrezentNaUrodziny", "#StoLat"]
      : ["#Życzenia"];
  const name = nameTag(recipientName);
  const tags = [...occasionTags, "#PiosenkaNaPrezent", "#PomysłNaPrezent", "#Prezent", "#Życzenia", "#PiosenkaDlaCiebie", "#StoLatCi", name && `#${name}`]
    .filter((t, i, all) => t && all.indexOf(t) === i);
  return `${what} dla: ${recipientName} 🎶❤️\n\nChcesz taką piosenkę dla bliskiej osoby? Zamów na stolatci.pl (link w bio) 🎁\n\n${ai}\n\n${tags.join(" ")}`;
}
