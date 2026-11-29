import { google } from "googleapis";
import { Readable } from "stream";

export interface YouTubeUploadInput {
  title: string;
  description: string;
  tags?: string[];
  privacyStatus: "private" | "unlisted" | "public";
  videoBuffer: Buffer;
}

export interface YouTubeUploadResult {
  status: "not_configured" | "uploaded" | "failed";
  videoId?: string;
  url?: string;
  privacyStatus?: "private" | "unlisted" | "public";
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

    return {
      status: "uploaded",
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      privacyStatus: input.privacyStatus,
    };
  } catch (error) {
    return {
      status: "failed",
      error: error instanceof Error ? error.message : "Nieznany błąd YouTube API",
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
