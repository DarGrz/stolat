// YouTube for the duck: only the subscriber count (channels.list, 1 unit a call → 1 440 units a
// day at one read a minute, out of the project's 10 000). The chat is not read: thresholds are the
// only interaction.
//
// Access: the project's existing YouTube OAuth (YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET,
// YOUTUBE_REFRESH_TOKEN — the same as production, scripts/youtube-auth.mjs). DUCK_YT_API_KEY
// (an API key) works too, if one is ever made.
const env = process.env;
const API = "https://youtube.googleapis.com/youtube/v3";
const KEY = env.DUCK_YT_API_KEY || "";
const HANDLE = (env.DUCK_CHANNEL_HANDLE || "StoLatCi").replace(/^@/, "");
const CHANNEL_ID = env.DUCK_CHANNEL_ID || "";
const hasOAuth = () => Boolean(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET && env.YOUTUBE_REFRESH_TOKEN);

export const hasYouTubeAccess = () => Boolean(KEY || hasOAuth());

let token = null;
async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET,
      refresh_token: env.YOUTUBE_REFRESH_TOKEN, grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`OAuth YouTube: ${data.error_description || data.error || res.status} (token wygasł? node scripts/youtube-auth.mjs)`);
  token = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return token.value;
}

/** The channel's subscriber count (YouTube rounds it to 3 digits above 1000). */
export async function subscriberCount() {
  const url = new URL(`${API}/channels`);
  url.searchParams.set("part", "statistics");
  if (CHANNEL_ID) url.searchParams.set("id", CHANNEL_ID);
  else url.searchParams.set("forHandle", HANDLE);
  const headers = {};
  if (KEY) url.searchParams.set("key", KEY);
  else headers.authorization = `Bearer ${await accessToken()}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`channels: HTTP ${res.status} ${data.error?.message ?? ""}`.trim());
  const n = Number(data.items?.[0]?.statistics?.subscriberCount);
  if (!Number.isFinite(n)) throw new Error(`channels: brak licznika subskrypcji dla ${CHANNEL_ID || `@${HANDLE}`}`);
  return n;
}
