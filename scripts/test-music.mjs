// Smoke test for MusicProvider (Kie / Suno / Mock).
// Usage: node --env-file=.env.local scripts/test-music.mjs
import { GoogleGenAI } from "@google/genai";

const mode = (process.env.MUSIC_PROVIDER || "mock").toLowerCase();
console.log("MUSIC_PROVIDER:", mode);

if (mode === "mock") {
  console.log("Tryb mock. Ustaw MUSIC_PROVIDER=kie + KIE_API_KEY (lub suno + SUNO_API_BASE_URL + SUNO_API_KEY) w .env.local.");
  process.exit(0);
}

const title = "Sto lat, Adamie!";
const lyrics = [
  "[Verse 1]",
  "Gdy akordeon w dłoniach brzmi,",
  "Adamie, dziś świętujesz Ty!",
  "[Chorus]",
  "Sto lat, Adamie, niech muzyka gra,",
  "Niech każdy dzień radość Ci da!",
].join("\n");
const style = "Upbeat Polish celebratory folk-pop with lively accordion, 122 BPM, warm Polish male vocals";

if (mode === "kie") {
  const key = process.env.KIE_API_KEY;
  if (!key) throw new Error("Brak KIE_API_KEY w .env.local");

  const res = await fetch("https://api.kie.ai/api/v1/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      customMode: true,
      instrumental: false,
      model: process.env.KIE_MUSIC_MODEL || "V4",
      title,
      prompt: lyrics,
      style,
      callBackUrl: "https://stolatci.pl/api/webhooks/kie",
    }),
  });
  const data = await res.json();
  console.log("KIE_SUBMIT:", res.status, JSON.stringify(data));
  const taskId = data?.data?.taskId;
  if (!taskId) process.exit(1);

  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 8000));
    const st = await fetch(
      `https://api.kie.ai/api/v1/generate/record-info?taskId=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${key}` } }
    );
    const info = await st.json();
    const status = info?.data?.status;
    console.log(`Poll #${i + 1}:`, status);
    if (status === "SUCCESS") {
      console.log("AUDIO_URLS:", JSON.stringify(info?.data?.response?.sunoData?.map((t) => t.audioUrl)));
      process.exit(0);
    }
    if (status === "FAILED") {
      console.error("FAILED:", JSON.stringify(info));
      process.exit(1);
    }
  }
} else if (mode === "suno") {
  const baseUrl = (process.env.SUNO_API_BASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUNO_API_KEY;
  if (!baseUrl || !key) throw new Error("Brak SUNO_API_BASE_URL lub SUNO_API_KEY w .env.local");

  const res = await fetch(`${baseUrl}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ title, prompt: lyrics, style, customMode: true, instrumental: false }),
  });
  console.log("SUNO_SUBMIT:", res.status, await res.text());
} else {
  console.log("Nieznany MUSIC_PROVIDER:", mode, "— użyj kie lub suno (lub mock).");
}
// Keep import valid in ESM
void GoogleGenAI;
