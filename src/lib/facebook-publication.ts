import { PUBLIC_CONSENT_VERSIONS, TIKTOK_CONSENT_VERSIONS } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

type FacebookOrder = Pick<OrderRecord, "paymentStatus" | "allowPublicDistribution" | "facebookConsentVersion" | "productionState" | "assets" | "youtubeResult" | "youtubeShortResult"> & Partial<Pick<OrderRecord, "freeSong">>;

/**
 * "video" = full film on the Facebook Page, "reel" = Short as a Facebook Reel, "instagram" = Short as an
 * Instagram Reel, "tiktok" = Short as a TikTok video (through Post for Me; only orders with the v2 consent).
 */
export type SocialKind = "video" | "reel" | "instagram" | "tiktok";
export const SOCIAL_KINDS: readonly SocialKind[] = ["video", "reel", "instagram", "tiktok"];

/** Whether the consent given with the order covers this kind. */
export function consentCovers(version: string | null | undefined, kind: SocialKind): boolean {
  return (kind === "tiktok" ? TIKTOK_CONSENT_VERSIONS : PUBLIC_CONSENT_VERSIONS).includes(version ?? "");
}

export function eligibleForFacebook(order: FacebookOrder, kind: SocialKind): boolean {
  // "Piosenki dnia" go to Facebook only as a vertical Reel, never as the horizontal film on the Page.
  if (kind === "video" && order.freeSong?.daily) return false;
  const youtube = kind === "video" ? order.youtubeResult : order.youtubeShortResult;
  return order.paymentStatus === "paid"
    && order.allowPublicDistribution
    && consentCovers(order.facebookConsentVersion, kind)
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
 * The post text. Instagram has no clickable links in captions ("link w bio") and live on
 * hashtags: the occasion, gift ideas and the name; Facebook keeps the short text with the link.
 */
export function socialCaption(kind: SocialKind, recipientName: string, occasion: string | null | undefined, siteUrl: string, songTitle?: string): string {
  if (kind === "tiktok") return tiktokCaption(recipientName, occasion, songTitle);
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

/**
 * TikTok: short and natural, like a person posting — the song's refrain (e.g. "Barbaro, hej, hej,
 * sto lat!"), a call to tag someone, the link in bio and five plain hashtags. No sentence about AI:
 * the post carries TikTok's own "AI-generated" label.
 */
export function tiktokCaption(recipientName: string, occasion: string | null | undefined, songTitle?: string): string {
  const hook = songTitle?.trim() || `${recipientName}, sto lat!`;
  const occasionTag = occasion === "imieniny" ? "#imieniny" : occasion === "urodziny" ? "#urodziny" : "#życzenia";
  const name = recipientName.toLocaleLowerCase("pl").replace(/[^\p{L}\p{N}]/gu, "");
  const nameTag = /^dla /i.test(recipientName) || !name ? "" : `#${name}`;
  const tags = [occasionTag, nameTag, "#stolat", "#prezent", "#piosenka"].filter(Boolean);
  return `${hook} 🎶\nOznacz kogoś, kto musi to usłyszeć 👇\nPiosenka z imieniem na prezent – link w bio\n\n${tags.join(" ")}`;
}

/**
 * "Piosenki dnia" (our own short songs): the title, the simple advice and where the full song is —
 * a link on Facebook, "link w bio" on Instagram and TikTok (no clickable links in their captions).
 */
export function dailySongCaption(kind: SocialKind, song: { title: string; tip?: string; fullUrl?: string }): string {
  const tip = song.tip?.trim();
  const ai = "Muzyka, wokal i obraz zostały wygenerowane z pomocą AI.";
  if (kind === "tiktok") {
    return [`${song.title} 🎶`, tip, "Cała piosenka na naszym YouTube – link w bio", "", "#dobrydzień #piosenka #motywacja #uśmiech #dlaciebie"]
      .filter((l) => l !== undefined).join("\n");
  }
  const tags = "#DobryDzień #PiosenkaNaDziś #Motywacja #DobryNastrój #StoLatCi";
  const lines = [
    `${song.title} 🎶`,
    tip ? `💡 Rada na dziś: ${tip}` : "",
    kind === "video"
      ? "Codziennie trzy nowe piosenki na dobry nastrój: rano, w południe i wieczorem."
      : kind === "instagram"
        ? "Cała piosenka na naszym kanale YouTube (link w bio)."
        : song.fullUrl ? `Cała piosenka: ${song.fullUrl}` : "Cała piosenka na naszym kanale YouTube StoLatCi.",
    ai,
    tags,
  ];
  return lines.filter(Boolean).join("\n\n");
}
