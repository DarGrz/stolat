// Full end-to-end pipeline: Gemini Lyrics -> (Kie/Suno Music + Gemini Omni Video) -> FFmpeg 1080p MP4
// Usage: node --env-file=.env.local scripts/generate-full-demo.mjs
import { GoogleGenAI, Type } from "@google/genai";
import { writeFile, mkdir } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);

const geminiKey = process.env.GEMINI_API_KEY;
const kieKey = process.env.KIE_API_KEY;
if (!geminiKey || !kieKey) {
  throw new Error("Wymagane GEMINI_API_KEY i KIE_API_KEY w .env.local");
}

const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
await mkdir(outDir, { recursive: true });

// 1. Gemini: full 2:45-3:25 Polish biesiada lyrics + Pixar 3D animation prompt
const aiText = new GoogleGenAI({ apiKey: geminiKey });
const lyricsPromptPayload = {
  occasionType: "urodziny",
  recipientName: "Janusz",
  hobbies: "wędkarstwo, łowienie ryb nad jeziorem, biesiada przy ognisku",
  musicStyle: "polska biesiada, skoczna, akordeon, wesoła",
  mood: "wesola",
};

console.log("1/4 Generowanie pełnego tekstu (Gemini)...");
const textRes = await aiText.models.generateContent({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  contents: `Wygeneruj pełny tekst piosenki (docelowo 2:45-3:25) oraz prompty dla zamówienia:\n${JSON.stringify(lyricsPromptPayload)}`,
  config: {
    systemInstruction: [
      "Jesteś polskim autorem piosenek biesiadnych i okolicznościowych.",
      "Napisz wesoły, chwytliwy polski tekst biesiadny z poprawną odmianą imienia Janusz (Januszu).",
      "Struktura obowiązkowa (28-36 wersów, na pełne ~3 minuty): [Intro], [Verse 1] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Verse 2] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Bridge] (4 wersy), [Instrumental Accordion Solo], [Final Chorus] (4-6 wersów), [Outro].",
      "Pole musicPrompt po angielsku: upbeat Polish biesiada feast song, lively accordion, acoustic guitar, brass, 124 BPM, cheerful Polish male vocals, festive singalong chorus.",
      "Pole animationPrompt po angielsku: Pixar 3D style animation of a cheerful mustached Polish fisherman Janusz in a fishing vest and bucket hat sitting by a golden sunset lake holding a fishing rod, gentle water ripples and swaying reeds, 5 seconds seamless 16:9 loop, stable camera, no text, no watermarks.",
    ].join(" "),
    thinkingConfig: { thinkingBudget: 256 },
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        lyrics: { type: Type.STRING },
        musicPrompt: { type: Type.STRING },
        animationPrompt: { type: Type.STRING },
      },
      required: ["title", "lyrics", "musicPrompt", "animationPrompt"],
    },
  },
});

const meta = JSON.parse(textRes.text);
console.log("Tytuł:", meta.title);
console.log("Tokeny tekstu:", JSON.stringify(textRes.usageMetadata));

// 2. Parallel: Kie.ai (Suno) + Gemini Omni (5s Pixar 3D video)
console.log("2/4 Równolegle: Muzyka (Kie/Suno) + Wideo (Gemini Omni 5s)...");
const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });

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
  console.log("Kie taskId:", taskId);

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
      const mp3Path = path.join(outDir, "janusz-wedkarz.mp3");
      await writeFile(mp3Path, Buffer.from(await audioRes.arrayBuffer()));
      return mp3Path;
    }
    if (status === "FAILED") throw new Error("Kie failed: " + JSON.stringify(info));
  }
  throw new Error("Kie timeout");
})();

const videoPromise = (async () => {
  const interaction = await aiOmni.interactions.create({
    model: process.env.VIDEO_MODEL || "gemini-omni-flash-preview",
    input: [
      {
        type: "text",
        text: `${meta.animationPrompt} Exactly 5 seconds long, stable camera, Pixar 3D style, no text, no watermarks.`,
      },
    ],
  });
  console.log("Omni usage:", JSON.stringify(interaction.usage));
  const data = interaction.output_video?.data;
  if (!data) throw new Error("Brak wideo z Gemini Omni");
  const rawPath = path.join(outDir, "janusz-wedkarz-raw.mp4");
  await writeFile(rawPath, Buffer.from(data, "base64"));
  return rawPath;
})();

const [mp3Path, rawVideoPath] = await Promise.all([musicPromise, videoPromise]);

// 3. Seamless loop
console.log("3/4 Tworzenie bezszwowej pętli...");
const loopPath = path.join(outDir, "janusz-wedkarz-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [
  rawVideoPath,
  loopPath,
  "1.2",
]);

// 4. Final 1080p MP4 assembly
console.log("4/4 Montaż finalnego teledysku 1080p...");
const finalPath = path.join(outDir, "janusz-wedkarz-teledysk.mp4");
await execFileAsync("ffmpeg", [
  "-y",
  "-v",
  "error",
  "-stream_loop",
  "-1",
  "-i",
  loopPath,
  "-i",
  mp3Path,
  "-map",
  "0:v:0",
  "-map",
  "1:a:0",
  "-vf",
  "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30",
  "-c:v",
  "libx264",
  "-preset",
  "medium",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  "-shortest",
  finalPath,
]);

const { stdout: probeOut } = await execFileAsync("ffprobe", [
  "-v",
  "error",
  "-show_entries",
  "format=duration,size",
  "-of",
  "default=nw=1",
  finalPath,
]);
console.log("GOTOWE:", finalPath);
console.log(probeOut.trim());
