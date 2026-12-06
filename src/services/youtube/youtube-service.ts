import { google } from "googleapis";
import { Readable } from "stream";

export interface YouTubeUploadInput {
  title: string;
  description: string;
  tags?: string[];
  privacyStatus: "private" | "unlisted" | "public";
  videoBuffer: Buffer;
  thumbnailBuffer?: Buffer;
  thumbnailMimeType?: "image/png" | "image/jpeg";
}

export interface YouTubeUploadResult {
  status: "not_configured" | "uploaded" | "failed";
  videoId?: string;
  url?: string;
  privacyStatus?: "private" | "unlisted" | "public";
  thumbnailSet?: boolean;
  thumbnailError?: string;
  error?: string;
}

function getOAuth2Client() {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const redirectUri = `${siteUrl.replace(/\/$/, "")}/api/oauth/youtube/callback`;

  if (!clientId || !clientSecret) {
    return null;
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function getYouTubeAuthUrl(state: string): string | null {
  const client = getOAuth2Client();
  if (!client) return null;

  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/youtube",
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly",
    ],
    state,
  });
}

export async function exchangeYouTubeCode(code: string) {
  const client = getOAuth2Client();
  if (!client) {
    throw new Error("YouTube OAuth credentials are not configured.");
  }
  const { tokens } = await client.getToken(code);
  return tokens;
}

export async function uploadYouTubeVideo(
  input: YouTubeUploadInput
): Promise<YouTubeUploadResult> {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;

  if (!client || !refreshToken) {
    return {
      status: "not_configured",
      error: "Brak skonfigurowanego połączenia OAuth YouTube (YOUTUBE_CLIENT_ID / YOUTUBE_REFRESH_TOKEN).",
    };
  }

  try {
    client.setCredentials({ refresh_token: refreshToken });
    const youtube = google.youtube({ version: "v3", auth: client });

    const response = await youtube.videos.insert({
      part: ["snippet", "status"],
      requestBody: {
        snippet: {
          title: input.title.slice(0, 100),
          description: input.description.slice(0, 5000),
          tags: input.tags ?? ["StoLatCi", "piosenka okolicznościowa", "życzenia"],
          categoryId: "10", // Music
          defaultLanguage: "pl",
        },
        status: {
          privacyStatus: input.privacyStatus,
          selfDeclaredMadeForKids: false,
          containsSyntheticMedia: true,
        },
      },
      media: {
        mimeType: "video/mp4",
        body: Readable.from(input.videoBuffer),
      },
    });

    const videoId = response.data.id;
    if (!videoId) {
      return { status: "failed", error: "YouTube API nie zwróciło videoId." };
    }

    let thumbnailSet: boolean | undefined;
    let thumbnailError: string | undefined;

    if (input.thumbnailBuffer) {
      try {
        await youtube.thumbnails.set({
          videoId,
          media: {
            mimeType: input.thumbnailMimeType ?? "image/png",
            body: Readable.from(input.thumbnailBuffer),
          },
        });
        thumbnailSet = true;
      } catch (thumbErr) {
        thumbnailSet = false;
        thumbnailError =
          thumbErr instanceof Error ? thumbErr.message : "Nie udało się ustawić miniatury YouTube.";
      }
    }

    return {
      status: "uploaded",
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      privacyStatus: input.privacyStatus,
      thumbnailSet,
      thumbnailError,
    };
  } catch (error) {
    return {
      status: "failed",
      error: error instanceof Error ? error.message : "Nieznany błąd YouTube API",
    };
  }
}

export async function setYouTubeThumbnail(params: {
  videoId: string;
  imageBuffer: Buffer;
  mimeType?: "image/png" | "image/jpeg";
}): Promise<{ ok: boolean; error?: string }> {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) {
    return { ok: false, error: "Brak konfiguracji OAuth YouTube." };
  }

  try {
    client.setCredentials({ refresh_token: refreshToken });
    const youtube = google.youtube({ version: "v3", auth: client });
    await youtube.thumbnails.set({
      videoId: params.videoId,
      media: {
        mimeType: params.mimeType ?? "image/png",
        body: Readable.from(params.imageBuffer),
      },
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Nie udało się ustawić miniatury YouTube.",
    };
  }
}

export async function getYouTubeVideoStatus(videoId: string) {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) return null;

  client.setCredentials({ refresh_token: refreshToken });
  const youtube = google.youtube({ version: "v3", auth: client });
  const res = await youtube.videos.list({
    part: ["status", "processingDetails"],
    id: [videoId],
  });

  return res.data.items?.[0] ?? null;
}

/** Hides an older film (set to private) when a corrected version replaces it. */
export async function hideYouTubeVideo(videoId: string): Promise<{ ok: boolean; error?: string }> {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) return { ok: false, error: "Brak konfiguracji OAuth YouTube." };
  try {
    client.setCredentials({ refresh_token: refreshToken });
    const youtube = google.youtube({ version: "v3", auth: client });
    await youtube.videos.update({ part: ["status"], requestBody: { id: videoId, status: { privacyStatus: "private" } } });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Nie udało się ukryć filmu na YouTube." };
  }
}

/** Deletes a video from our channel for good; a video that is already gone counts as deleted. */
export async function deleteYouTubeVideo(videoId: string): Promise<{ ok: boolean; error?: string }> {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) return { ok: false, error: "Brak konfiguracji OAuth YouTube." };
  try {
    client.setCredentials({ refresh_token: refreshToken });
    const youtube = google.youtube({ version: "v3", auth: client });
    await youtube.videos.delete({ id: videoId });
    return { ok: true };
  } catch (error) {
    if ((error as { code?: number }).code === 404) return { ok: true };
    return { ok: false, error: error instanceof Error ? error.message : "Nie udało się usunąć filmu z YouTube." };
  }
}

/** Adds a top-level comment from our channel under a video (the full "youtube" scope allows it). */
export async function commentOnYouTubeVideo(videoId: string, text: string): Promise<{ ok: boolean; commentId?: string; error?: string }> {
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) return { ok: false, error: "Brak konfiguracji OAuth YouTube." };
  try {
    client.setCredentials({ refresh_token: refreshToken });
    const youtube = google.youtube({ version: "v3", auth: client });
    const res = await youtube.commentThreads.insert({
      part: ["snippet"],
      requestBody: { snippet: { videoId, topLevelComment: { snippet: { textOriginal: text } } } },
    });
    return { ok: true, commentId: res.data.id ?? undefined };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Nie udało się dodać komentarza na YouTube." };
  }
}

let channelId: string | null = null;

/** Our channel's id (for the live stream embed in Admin → Koncert); null without YouTube access. */
export async function getYouTubeChannelId(): Promise<string | null> {
  if (channelId) return channelId;
  const client = getOAuth2Client();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!client || !refreshToken) return null;
  client.setCredentials({ refresh_token: refreshToken });
  const youtube = google.youtube({ version: "v3", auth: client });
  const res = await youtube.channels.list({ part: ["id"], mine: true });
  channelId = res.data.items?.[0]?.id ?? null;
  return channelId;
}
