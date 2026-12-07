import { FacebookPublishError, GRAPH, graphRequest, postJson } from "@/services/facebook/facebook-service";
import { tiktokEnabled } from "@/services/postforme/postforme-service";

/**
 * Instagram Reels through the Instagram Graph API (Facebook Login variant):
 * the professional Instagram account is linked to the StoLatCi Facebook Page and the
 * Page token carries `instagram_basic` + `instagram_content_publish`.
 */
export interface InstagramConfig {
  accountId: string;
  accessToken: string;
}

export function instagramEnabled(): boolean {
  return process.env.INSTAGRAM_PUBLISH_ENABLED === "true";
}

/** Drops Instagram and TikTok queue entries from admin views while that publishing is switched off. */
export function visibleSocialPublications<T extends { kind: string }>(items: T[]): T[] {
  return items.filter((item) => (item.kind !== "instagram" || instagramEnabled()) && (item.kind !== "tiktok" || tiktokEnabled()));
}

export function instagramConfig(): InstagramConfig | null {
  if (!instagramEnabled()) return null;
  const accountId = process.env.INSTAGRAM_ACCOUNT_ID?.trim();
  const accessToken = (process.env.INSTAGRAM_ACCESS_TOKEN || process.env.FACEBOOK_PAGE_ACCESS_TOKEN)?.trim();
  if (!accountId || !/^\d+$/.test(accountId) || !accessToken) {
    throw new Error("Brak poprawnej konfiguracji INSTAGRAM_ACCOUNT_ID / tokenu Instagrama.");
  }
  return { accountId, accessToken };
}

let linkedAccountId: string | undefined;

/**
 * instagramConfig, but when INSTAGRAM_ACCOUNT_ID is not set (the production runner lacked it)
 * the Instagram account linked to the Facebook Page is used.
 */
export async function resolveInstagramConfig(): Promise<InstagramConfig | null> {
  if (!instagramEnabled()) return null;
  const accessToken = (process.env.INSTAGRAM_ACCESS_TOKEN || process.env.FACEBOOK_PAGE_ACCESS_TOKEN)?.trim();
  const pageId = process.env.FACEBOOK_PAGE_ID?.trim();
  if (!process.env.INSTAGRAM_ACCOUNT_ID?.trim() && accessToken && pageId && !linkedAccountId) {
    const page = await postJson(`${GRAPH}/${pageId}?fields=instagram_business_account`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    }, false, "Instagram").catch(() => null);
    linkedAccountId = (page?.instagram_business_account as { id?: string } | undefined)?.id;
  }
  if (!process.env.INSTAGRAM_ACCOUNT_ID?.trim() && linkedAccountId && accessToken) return { accountId: linkedAccountId, accessToken };
  return instagramConfig();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates a Reels container from a public video URL, waits until Instagram has processed
 * it and publishes it. Returns the Instagram media id.
 * Before `media_publish` nothing is public, so failures there are safe to retry.
 */
export async function publishInstagramReel(
  config: InstagramConfig,
  input: { videoUrl: string; caption: string },
  saveContainerId: (containerId: string) => Promise<void>,
  options: { pollMs?: number; maxWaitMs?: number } = {},
): Promise<string> {
  const pollMs = options.pollMs ?? 5_000;
  const maxWaitMs = options.maxWaitMs ?? 150_000;

  const container = await postJson(`${GRAPH}/${config.accountId}/media`, graphRequest(config, {
    media_type: "REELS",
    video_url: input.videoUrl,
    caption: input.caption,
    share_to_feed: true,
  }), false, "Instagram");
  if (typeof container.id !== "string" || !/^\d+$/.test(container.id)) {
    throw new FacebookPublishError("Instagram nie zwrócił identyfikatora kontenera.", false);
  }
  const containerId = container.id;
  await saveContainerId(containerId);

  const started = Date.now();
  for (;;) {
    const status = await postJson(`${GRAPH}/${containerId}?fields=status_code`, {
      method: "GET",
      headers: { Authorization: `Bearer ${config.accessToken}` },
    }, false, "Instagram");
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new FacebookPublishError(`Instagram nie przetworzył filmu (${status.status_code}).`, false);
    }
    if (Date.now() - started > maxWaitMs) {
      throw new FacebookPublishError("Instagram przetwarza film zbyt długo — spróbuj ponownie.", false);
    }
    await sleep(pollMs);
  }

  const published = await postJson(`${GRAPH}/${config.accountId}/media_publish`, graphRequest(config, {
    creation_id: containerId,
  }), true, "Instagram");
  if (typeof published.id !== "string" || !/^\d+$/.test(published.id)) {
    throw new FacebookPublishError("Instagram nie potwierdził publikacji rolki.", true);
  }
  return published.id;
}

/**
 * A 9:16 picture as an Instagram story (the feed takes 4:5 at most). Stories carry no caption.
 * Returns the Instagram media id.
 */
export async function publishInstagramStoryImage(config: InstagramConfig, imageUrl: string, options: { pollMs?: number; maxWaitMs?: number } = {}): Promise<string> {
  const container = await postJson(`${GRAPH}/${config.accountId}/media`, graphRequest(config, {
    media_type: "STORIES",
    image_url: imageUrl,
  }), false, "Instagram");
  if (typeof container.id !== "string" || !/^\d+$/.test(container.id)) {
    throw new FacebookPublishError("Instagram nie zwrócił identyfikatora kontenera.", false);
  }
  const started = Date.now();
  for (;;) {
    const status = await postJson(`${GRAPH}/${container.id}?fields=status_code`, {
      method: "GET",
      headers: { Authorization: `Bearer ${config.accessToken}` },
    }, false, "Instagram");
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new FacebookPublishError(`Instagram nie przetworzył obrazu (${status.status_code}).`, false);
    }
    if (Date.now() - started > (options.maxWaitMs ?? 60_000)) throw new FacebookPublishError("Instagram przetwarza obraz zbyt długo.", false);
    await sleep(options.pollMs ?? 3_000);
  }
  const published = await postJson(`${GRAPH}/${config.accountId}/media_publish`, graphRequest(config, { creation_id: container.id }), true, "Instagram");
  if (typeof published.id !== "string") throw new FacebookPublishError("Instagram nie potwierdził publikacji relacji.", true);
  return published.id;
}
