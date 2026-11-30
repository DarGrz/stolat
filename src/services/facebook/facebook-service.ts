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
    throw new FacebookPublishError(`${platform} odrzucił żądanie (HTTP ${response.status}).`, publishing && response.status >= 500);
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
  const finish = await postJson(`${GRAPH}/${config.pageId}/video_reels`, graphRequest(config, {
    upload_phase: "finish",
    video_id: videoId,
    video_state: "PUBLISHED",
    description: input.description,
    is_ai_generated: true,
  }), true);
  if (finish.success !== true) throw new FacebookPublishError("Facebook nie potwierdził publikacji rolki.", true);
  return videoId;
}
