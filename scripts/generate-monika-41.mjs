// Complete E2E test: 41st birthday for Monika (FPV group card + 2-scene Omni loop + Suno V4_5 + FFmpeg 1080p + YouTube private upload)
// Usage: node --env-file=.env.local scripts/generate-monika-41.mjs
import { GoogleGenAI, Type } from "@google/genai";
import { google } from "googleapis";
import { createReadStream } from "fs";
import { writeFile, mkdir } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const geminiKey = process.env.GEMINI_API_KEY;
const kieKey = process.env.KIE_API_KEY;
if (!geminiKey || !kieKey) throw new Error("Missing GEMINI_API_KEY or KIE_API_KEY");

const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
await mkdir(outDir, { recursive: true });

const aiText = new GoogleGenAI({ apiKey: geminiKey });
const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });

console.log("1/5 Generowanie tekstu na 41. urodziny Moniki (Gemini)...");
const textRes = await aiText.models.generateContent({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  contents:
    'Wygeneruj pełny tekst piosenki (docelowo 2:45-3:25) na 41. urodziny dla Moniki (odmiana: Moniko!). Charakter: wesoła, wzruszająca, ciepła.',
  config: {
    systemInstruction: [
      "Jesteś polskim autorem piosenek okolicznościowych StoLatCi.pl.",
      "Napisz radosną, ciepłą piosenkę na 41. urodziny Moniki (wpleć liczbę 41 lub czterdzieste pierwsze urodziny w naturalny, sympatyczny sposób).",
      "Struktura obowiązkowa (28-36 wersów, na pełne ~3 minuty): [Intro], [Verse 1] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Verse 2] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Bridge] (4 wersy), [Instrumental Solo], [Final Chorus] (4-6 wersów), [Outro].",
      "Pole musicPrompt po angielsku: upbeat warm Polish pop celebration song, acoustic guitar, piano, soft brass, 122 BPM, cheerful Polish vocals, catchy chorus.",
      "Pole scene1Prompt po angielsku: Pixar 3D style, warm sunlit cozy living room decorated with gold and navy balloons, friends and family smiling and clapping happily around a table, 5 seconds, stable camera, 16:9, no text.",
      "Pole scene2Prompt po angielsku: Pixar 3D style, same cozy sunlit living room with gold and navy balloons, sparklers and birthday cake glowing on the table as everyone raises champagne glasses in a joyful toast, 5 seconds, stable camera, 16:9, no text.",
    ].join(" "),
    thinkingConfig: { thinkingBudget: 256 },
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        lyrics: { type: Type.STRING },
        musicPrompt: { type: Type.STRING },
        scene1Prompt: { type: Type.STRING },
        scene2Prompt: { type: Type.STRING },
      },
      required: ["title", "lyrics", "musicPrompt", "scene1Prompt", "scene2Prompt"],
    },
  },
});

const meta = JSON.parse(textRes.text);
console.log("Tytuł:", meta.title);

console.log("2/5 Równolegle: Kartka FPV + Muzyka (Kie/Suno) + 2 sceny (Gemini Omni)...");
const cardPromise = (async () => {
  const res = await aiText.models.generateContent({
    model: "gemini-3.1-flash-image",
    contents:
      'A 16:9 Pixar 3D first-person POV view looking at a joyful group of smiling friends and family gathered in a warm cozy room with gold and navy balloons, holding champagne flutes and a glowing white birthday cake with lit "41" candles toward the viewer as if singing happy birthday to you. Centered in clean golden 3D lettering ONLY: "Sto Lat, Moniko!" and smaller subtitle below: "Wszystkiego najlepszego na 41. urodziny!". No banners, no other text.',
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } },
  });
  const part = (res.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part) throw new Error("Brak obrazka kartki FPV");
  const cardPath = path.join(outDir, "monika-41-kartka.png");
  await writeFile(cardPath, Buffer.from(part.inlineData.data, "base64"));
  return cardPath;
})();

const musicPromise = (async () => {
  const res = await fetch("https://api.kie.ai/api/v1/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${kieKey}` },
    body: JSON.stringify({
      customMode: true,
      instrumental: false,
      model: process.env.KIE_MUSIC_MODEL || "V4_5",
      title: meta.title,
      prompt: meta.lyrics,
      style: meta.musicPrompt,
      callBackUrl: "https://stolatci.pl/api/webhooks/kie",
    }),
  });
  const submitData = await res.json();
  const taskId = submitData?.data?.taskId;
  if (!taskId) throw new Error("Kie submit failed: " + JSON.stringify(submitData));

  for (let i = 0; i < 35; i++) {
    await new Promise((r) => setTimeout(r, 8000));
    const st = await fetch(
      `https://api.kie.ai/api/v1/generate/record-info?taskId=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${kieKey}` } }
    );
    const info = await st.json();
    const status = info?.data?.status;
    console.log(`Kie poll #${i + 1}:`, status);
    if (status === "SUCCESS") {
      const url = info?.data?.response?.sunoData?.[0]?.audioUrl;
      if (!url) throw new Error("Brak audioUrl w Kie");
      const audioRes = await fetch(url);
      const mp3Path = path.join(outDir, "monika-41.mp3");
      await writeFile(mp3Path, Buffer.from(await audioRes.arrayBuffer()));
      return mp3Path;
    }
    if (status === "FAILED") throw new Error("Kie failed: " + JSON.stringify(info));
  }
  throw new Error("Kie timeout");
})();

const omniModel = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const videoPromises = [meta.scene1Prompt, meta.scene2Prompt].map(async (prompt, idx) => {
  const interaction = await aiOmni.interactions.create({
    model: omniModel,
    input: [{ type: "text", text: `${prompt} Exactly 5 seconds long, no text, no watermarks.` }],
  });
  console.log(`Omni scena ${idx + 1} usage:`, JSON.stringify(interaction.usage));
  const data = interaction.output_video?.data;
  if (!data) throw new Error(`Brak wideo dla sceny ${idx + 1}`);
  const p = path.join(outDir, `monika-41-s${idx + 1}.mp4`);
  await writeFile(p, Buffer.from(data, "base64"));
  return p;
});

const [cardPath, mp3Path, s1Path, s2Path] = await Promise.all([
  cardPromise,
  musicPromise,
  ...videoPromises,
]);

console.log("3/5 Łączenie 2 scen w bezszwową pętlę...");
const { stdout: s1DurStr } = await execFileAsync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", s1Path,
]);
const s1Dur = Number.parseFloat(s1DurStr.trim());
const twoRaw = path.join(outDir, "monika-41-2scenes-raw.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-i", s1Path, "-i", s2Path,
  "-filter_complex",
  `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v0];[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v1];[v0][v1]xfade=transition=fade:duration=0.8:offset=${(s1Dur - 0.8).toFixed(2)}[vout]`,
  "-map", "[vout]", "-an", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart", twoRaw,
]);

const loopPath = path.join(outDir, "monika-41-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [twoRaw, loopPath, "1.0"]);

console.log("4/5 Montaż finalnego teledysku 1080p...");
const { stdout: mp3DurStr } = await execFileAsync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3Path,
]);
const dur = Number.parseFloat(mp3DurStr.trim());
const introDur = 3.5;
const outroDur = 3.5;
const fadeDur = 0.8;
const midDur = Math.max(4, dur - introDur - outroDur + fadeDur * 2);
const off1 = (introDur - fadeDur).toFixed(2);
const off2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

const finalPath = path.join(outDir, "monika-41-teledysk.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-loop", "1", "-t", String(introDur), "-i", cardPath,
  "-stream_loop", "-1", "-i", loopPath,
  "-loop", "1", "-t", String(outroDur), "-i", cardPath,
  "-i", mp3Path,
  "-filter_complex",
  [
    `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.6[intro]`,
    `[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
    `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=2.8:d=0.7[outro]`,
    `[intro][mid]xfade=transition=fade:duration=${fadeDur}:offset=${off1}[v1]`,
    `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${off2}[vout]`,
  ].join(";"),
  "-map", "[vout]", "-map", "3:a:0",
  "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", finalPath,
]);

console.log("5/5 Upload testowy na YouTube (privacyStatus: private)...");
const oauth2 = new google.auth.OAuth2(
  process.env.YOUTUBE_CLIENT_ID,
  process.env.YOUTUBE_CLIENT_SECRET,
  "http://localhost:3000/api/oauth/youtube/callback"
);
oauth2.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
const yt = google.youtube({ version: "v3", auth: oauth2 });

const uploadRes = await yt.videos.insert({
  part: ["snippet", "status"],
  requestBody: {
    snippet: {
      title: `${meta.title} | Piosenka na 41. urodziny dla Moniki`,
      description:
        "Spersonalizowana piosenka urodzinowa na 41. urodziny Moniki stworzona na https://stolatci.pl\n\nNie składaj życzeń. Zaśpiewaj je!",
      tags: ["StoLatCi", "piosenka urodzinowa", "41 urodziny", "życzenia"],
      categoryId: "10",
      defaultLanguage: "pl",
    },
    status: {
      privacyStatus: "private",
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
    },
  },
  media: {
    mimeType: "video/mp4",
    body: createReadStream(finalPath),
  },
});

console.log("YT_UPLOADED_ID:", uploadRes.data.id);
console.log("YT_URL:", `https://www.youtube.com/watch?v=${uploadRes.data.id}`);
