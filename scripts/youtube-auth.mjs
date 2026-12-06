// One-shot YouTube OAuth 2.0 helper:
// 1. Starts temporary HTTP server on port 3000
// 2. Prints Google OAuth consent URL
// 3. Exchanges ?code= for tokens, saves YOUTUBE_REFRESH_TOKEN to .env.local, and verifies channel
import http from "http";
import fs from "fs";
import { google } from "googleapis";

const clientId = process.env.YOUTUBE_CLIENT_ID;
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
const redirectUri = "http://localhost:3000/api/oauth/youtube/callback";

if (!clientId || !clientSecret) {
  console.error("Brak YOUTUBE_CLIENT_ID lub YOUTUBE_CLIENT_SECRET w .env.local");
  process.exit(1);
}

const oauth2 = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
const authUrl = oauth2.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: [
    "https://www.googleapis.com/auth/youtube",
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
    // Replying to comments on our films.
    "https://www.googleapis.com/auth/youtube.force-ssl",
  ],
});

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/api/oauth/youtube/callback")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const url = new URL(req.url, "http://localhost:3000");
  const code = url.searchParams.get("code");
  const err = url.searchParams.get("error");

  if (err || !code) {
    res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<h1>Błąd autoryzacji: ${err || "brak kodu"}</h1>`);
    server.close();
    process.exit(1);
  }

  try {
    const { tokens } = await oauth2.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error("Google nie zwróciło refresh_token. Odwołaj dostęp w koncie Google i spróbuj ponownie.");
    }

    let env = fs.readFileSync("/Users/dargrz/Projekty/stolatci.pl/.env.local", "utf8");
    const re = /^YOUTUBE_REFRESH_TOKEN=.*$/m;
    if (re.test(env)) {
      env = env.replace(re, `YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}`);
    } else {
      env += `\nYOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}\n`;
    }
    fs.writeFileSync("/Users/dargrz/Projekty/stolatci.pl/.env.local", env);

    oauth2.setCredentials(tokens);
    const youtube = google.youtube({ version: "v3", auth: oauth2 });
    const ch = await youtube.channels.list({ part: ["snippet"], mine: true });
    const channelTitle = ch.data.items?.[0]?.snippet?.title || "Połączono";

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<h1>Połączono kanał YouTube: ${channelTitle}</h1><p>Możesz zamknąć tę kartę i wrócić do terminala.</p>`);
    console.log("YOUTUBE_CONNECTED_CHANNEL:", channelTitle);
    server.close();
    process.exit(0);
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<h1>Błąd: ${e instanceof Error ? e.message : String(e)}</h1>`);
    console.error("OAUTH_ERROR:", e);
    server.close();
    process.exit(1);
  }
});

server.listen(3000, () => {
  console.log("\nOtwórz ten link w przeglądarce i zaloguj się na konto kanału StoLatCi.pl:\n");
  console.log(authUrl);
  console.log("\nCzekam na powrót z Google na http://localhost:3000/api/oauth/youtube/callback ...\n");
});
