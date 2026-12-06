export const GRAPH = "https://graph.facebook.com/v27.0";
const GRAPH_VIDEO = "https://graph-video.facebook.com/v27.0";
const UPLOAD = "https://rupload.facebook.com/video-upload/v27.0";

export class FacebookPublishError extends Error {
  constructor(message: string, readonly needsReview: boolean) {
    super(message);
  }
}

export interface FacebookConfig {
  pageId: string;
  accessToken: string;
}

export function facebookConfig(): FacebookConfig | null {
  if (process.env.FACEBOOK_PUBLISH_ENABLED !== "true") return null;
  const pageId = process.env.FACEBOOK_PAGE_ID?.trim();
  const accessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  if (!pageId || !/^\d+$/.test(pageId) || !accessToken) {
    throw new Error("Brak poprawnej konfiguracji FACEBOOK_PAGE_ID / FACEBOOK_PAGE_ACCESS_TOKEN.");
  }
  return { pageId, accessToken };
}

/** Facebook's own reason for an error (message, code, subcode, trace id), so it shows in the admin panel. */
function graphErrorDetails(body: unknown): string {
  const e = (body as { error?: { message?: unknown; code?: unknown; error_subcode?: unknown; fbtrace_id?: unknown } } | null)?.error;
  if (!e || typeof e !== "object") return "";
  const message = typeof e.message === "string" ? e.message.replace(/\s+/g, " ").slice(0, 160) : "";
  const code = [e.code, e.error_subcode].filter((v) => typeof v === "number" || typeof v === "string").join("/");
  const trace = typeof e.fbtrace_id === "string" ? ` trace ${e.fbtrace_id}` : "";
  return `: ${[message, code && `kod ${code}`].filter(Boolean).join(", ")}${trace}`;
}

export async function postJson(
  url: string,
  init: RequestInit,
  publishing: boolean,
  platform = "Facebook",
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
  } catch {
    throw new FacebookPublishError(`Nie udało się połączyć z platformą ${platform}.`, publishing);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new FacebookPublishError(`Nieprawidłowa odpowiedź (${platform}, HTTP ${response.status}).`, publishing);
  }
  if (!response.ok || !body || typeof body !== "object" || "error" in body) {
    throw new FacebookPublishError(`${platform} odrzucił żądanie (HTTP ${response.status})${graphErrorDetails(body)}.`, publishing && response.status >= 500);
  }
  return body as Record<string, unknown>;
}

export function graphRequest(config: { accessToken: string }, body: Record<string, string | boolean>): RequestInit {
  return {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function publishFacebookVideo(
  config: FacebookConfig,
  input: { fileUrl: string; title: string; description: string },
): Promise<string> {
  const result = await postJson(`${GRAPH_VIDEO}/${config.pageId}/videos`, graphRequest(config, {
    file_url: input.fileUrl,
    title: input.title,
    description: input.description,
  }), true);
  if (typeof result.id !== "string" || !/^\d+$/.test(result.id)) {
    throw new FacebookPublishError("Facebook nie zwrócił identyfikatora filmu.", true);
  }
  return result.id;
}

export async function publishFacebookReel(
  config: FacebookConfig,
  input: { fileUrl: string; description: string },
  saveVideoId: (videoId: string) => Promise<void>,
  finishWaits?: number[],
): Promise<string> {
  const start = await postJson(`${GRAPH}/${config.pageId}/video_reels`, graphRequest(config, {
    upload_phase: "start",
  }), false);
  if (typeof start.video_id !== "string" || !/^\d+$/.test(start.video_id)) {
    throw new FacebookPublishError("Facebook nie zwrócił identyfikatora rolki.", false);
  }
  const videoId = start.video_id;
  await saveVideoId(videoId);
  const upload = await postJson(`${UPLOAD}/${videoId}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${config.accessToken}`, file_url: input.fileUrl },
  }, false);
  if (upload.success !== true) throw new FacebookPublishError("Facebook nie potwierdził przesłania rolki.", false);
  await finishFacebookReel(config, videoId, input.description, finishWaits);
  return videoId;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Publishing phase of an uploaded reel: "not_started", "in_progress", "complete", … (null when unknown). */
async function reelPublishing(config: FacebookConfig, videoId: string): Promise<string | null> {
  try {
    const res = await fetch(`${GRAPH}/${videoId}?fields=status`, {
      headers: { Authorization: `Bearer ${config.accessToken}` },
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json()) as { status?: { publishing_phase?: { status?: string } } };
    return body.status?.publishing_phase?.status ?? null;
  } catch {
    return null;
  }
}

/**
 * Last step of a reel. Facebook sometimes answers 500 here although the file is uploaded;
 * the reel then waits unpublished. Retry while Facebook confirms publishing has not started
 * (so a retry can never publish it twice).
 */
export async function finishFacebookReel(
  config: FacebookConfig,
  videoId: string,
  description: string,
  waits: number[] = [5_000, 20_000, 60_000],
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      const finish = await postJson(`${GRAPH}/${config.pageId}/video_reels`, graphRequest(config, {
        upload_phase: "finish",
        video_id: videoId,
        video_state: "PUBLISHED",
        description,
        is_ai_generated: true,
      }), true);
      if (finish.success !== true) throw new FacebookPublishError("Facebook nie potwierdził publikacji rolki.", true);
      return;
    } catch (error) {
      if (!(error instanceof FacebookPublishError) || attempt >= waits.length) throw error;
      await sleep(waits[attempt]);
      const phase = await reelPublishing(config, videoId);
      if (phase && phase !== "not_started") return; // it went through after all
      if (phase !== "not_started") throw error; // unknown state: leave it for review
    }
  }
}

/** A photo post on the Page from a public image URL. Returns the post id. */
export async function publishFacebookPhoto(config: FacebookConfig, input: { imageUrl: string; caption: string }): Promise<string> {
  const result = await postJson(`${GRAPH}/${config.pageId}/photos`, graphRequest(config, {
    url: input.imageUrl,
    message: input.caption,
    published: true,
  }), true);
  const id = result.post_id ?? result.id;
  if (typeof id !== "string") throw new FacebookPublishError("Facebook nie zwrócił identyfikatora posta.", true);
  return id;
}

/**
 * Deletes a Facebook video or Reel, or an Instagram post, with the given token. An object
 * that no longer exists counts as deleted.
 */
export async function deleteGraphObject(accessToken: string, id: string, platform = "Facebook"): Promise<{ ok: boolean; error?: string }> {
  try {
    const response = await fetch(`${GRAPH}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await response.json().catch(() => null)) as { success?: boolean; error?: { code?: number; error_subcode?: number } } | null;
    if (response.ok && body?.success !== false && !body?.error) return { ok: true };
    if (body?.error?.code === 100 && body.error.error_subcode === 33) return { ok: true };
    return { ok: false, error: `${platform} odrzucił usunięcie (HTTP ${response.status})${graphErrorDetails(body)}.` };
  } catch {
    return { ok: false, error: `Nie udało się połączyć z platformą ${platform}.` };
  }
}
