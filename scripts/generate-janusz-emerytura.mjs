// Complete brand-consistent 5x5s pipeline: Janusz Emerytura (custom occasion, navy+gold Pixar 3D, Polish-only card, 16:9 + 9:16 + 4:5 + 1:1 + MP3 + YouTube public upload)
// Usage: node --env-file=.env.local scripts/generate-janusz-emerytura.mjs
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

const BRAND_BIBLE =
  "Consistent StoLatCi.pl Pixar 3D animation style, deep navy blue (#0F2238) and warm gold (#D8B06A / #FFE0A2) accents with soft golden bokeh lighting, central subject composition with generous side margins for vertical cropping, stable camera, NO children or spouse depicted, NO text, NO watermarks.";

console.log("1/5 Generowanie tekstu i 5 scen na emeryturę Janusza (Gemini)...");
const textRes = await aiText.models.generateContent({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  contents:
    'Wygeneruj pełny tekst piosenki (docelowo 2:45-3:25) na okazję: "Przejście na emeryturę" dla Janusza (odmiana: Januszu). Nastrój: wesoła, ciepła, z szacunkiem i humorem o wolnym czasie, podróżach i odpoczynku. Nie wymyślaj dzieci ani małżonki.',
  config: {
    systemInstruction: [
      "Jesteś polskim autorem piosenek okolicznościowych StoLatCi.pl.",
      "Napisz radosną, ciepłą piosenkę z okazji przejścia na emeryturę dla Janusza.",
      "Nie wymyślaj dzieci ani rodziny, skoro nie podano ich w danych.",
      "Struktura obowiązkowa (28-36 wersów, na pełne ~3 minuty): [Intro], [Verse 1] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Verse 2] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Bridge] (4 wersy), [Instrumental Solo], [Final Chorus] (4-6 wersów), [Outro].",
      "Pole musicPrompt po angielsku: upbeat cheerful Polish pop-biesiada celebration song, warm acoustic guitar, accordion, light brass, 122 BPM, charismatic Polish male vocals, catchy singalong chorus.",
      `Wygeneruj 5 spójnych scen po angielsku (scene1Prompt..scene5Prompt) w stałej palecie StoLatCi.pl (${BRAND_BIBLE}), przedstawiających sympatycznego Janusza (ok. 65 lat, elegancka granatowa marynarka lub wygodny sweter ze złotym akcentem) cieszącego się zasłużoną emeryturą (bez budzika, kawa na słonecznym tarasie, pakowanie walizki w podróż, spacer w górach/nad jeziorem o złotej godzinie, w finale złoty zegarek i toast szampanem z granatowo-złotymi balonami).`,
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
        scene3Prompt: { type: Type.STRING },
        scene4Prompt: { type: Type.STRING },
        scene5Prompt: { type: Type.STRING },
      },
      required: [
        "title",
        "lyrics",
        "musicPrompt",
        "scene1Prompt",
        "scene2Prompt",
        "scene3Prompt",
        "scene4Prompt",
        "scene5Prompt",
      ],
    },
  },
});

const meta = JSON.parse(textRes.text);
console.log("Tytuł:", meta.title);

console.log("2/5 Równolegle: Kartka PL + Muzyka (Kie/Suno) + 5 scen po 5s (Gemini Omni)...");
const cardPromise = (async () => {
  const res = await aiText.models.generateContent({
    model: "gemini-3.1-flash-image",
    contents:
      'A 16:9 luxury celebratory Pixar 3D card on a deep navy blue (#0F2238) background with warm golden bokeh lights. Gold and navy balloons, a vintage gold pocket watch, a luxury navy gift box with gold ribbon, and two crystal champagne flutes clinking. Centered in clean golden 3D lettering ONLY: "Sto Lat, Januszu!" and smaller subtitle below: "Wspaniałej i radosnej emerytury!". ALL visible text MUST be strictly in Polish ONLY. NEVER write "Happy Birthday", "Retirement", or any English words. No banners, no children.',
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } },
  });
  const part = (res.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part) throw new Error("Brak obrazka kartki");
  const cardPath = path.join(outDir, "janusz-emerytura-kartka.png");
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
      const mp3Path = path.join(outDir, "janusz-emerytura.mp3");
      await writeFile(mp3Path, Buffer.from(await audioRes.arrayBuffer()));
      return mp3Path;
    }
    if (status === "FAILED") throw new Error("Kie failed: " + JSON.stringify(info));
  }
  throw new Error("Kie timeout");
})();

const omniModel = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const scenePrompts = [
  meta.scene1Prompt,
  meta.scene2Prompt,
  meta.scene3Prompt,
  meta.scene4Prompt,
  meta.scene5Prompt,
];

const videoPromises = scenePrompts.map(async (prompt, idx) => {
  const interaction = await aiOmni.interactions.create({
    model: omniModel,
    input: [
      {
        type: "text",
        text: `${prompt} Exactly 5 seconds long. ${BRAND_BIBLE}`,
      },
    ],
  });
  console.log(`Omni scena ${idx + 1} usage:`, JSON.stringify(interaction.usage));
  const data = interaction.output_video?.data;
  if (!data) throw new Error(`Brak wideo dla sceny ${idx + 1}`);
  const p = path.join(outDir, `janusz-emerytura-s${idx + 1}.mp4`);
  await writeFile(p, Buffer.from(data, "base64"));
  return p;
});

const [cardPath, mp3Path, ...scenePaths] = await Promise.all([
  cardPromise,
  musicPromise,
  ...videoPromises,
]);

console.log("3/5 Łączenie 5 scen po 5s w bezszwową pętlę...");
const durs = await Promise.all(
  scenePaths.map(async (p) => {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p,
    ]);
    return Number.parseFloat(stdout.trim());
  })
);
const fade = 0.8;
let curOffset = durs[0] - fade;
const offsets = [curOffset];
for (let i = 1; i < durs.length - 1; i++) {
  curOffset += durs[i] - fade;
  offsets.push(curOffset);
}

const fiveRaw = path.join(outDir, "janusz-emerytura-5scenes-raw.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-i", scenePaths[0], "-i", scenePaths[1], "-i", scenePaths[2], "-i", scenePaths[3], "-i", scenePaths[4],
  "-filter_complex",
  [
    "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v0]",
    "[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v1]",
    "[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v2]",
    "[3:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v3]",
    "[4:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v4]",
    `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${offsets[0].toFixed(2)}[vx1]`,
    `[vx1][v2]xfade=transition=fade:duration=${fade}:offset=${offsets[1].toFixed(2)}[vx2]`,
    `[vx2][v3]xfade=transition=fade:duration=${fade}:offset=${offsets[2].toFixed(2)}[vx3]`,
    `[vx3][v4]xfade=transition=fade:duration=${fade}:offset=${offsets[3].toFixed(2)}[vout]`,
  ].join(";"),
  "-map", "[vout]", "-an", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart", fiveRaw,
]);

const loopPath = path.join(outDir, "janusz-emerytura-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [fiveRaw, loopPath, "1.0"]);

console.log("4/5 Montaż 16:9 + 9:16 + 4:5 + 1:1...");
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

const full16x9 = path.join(outDir, "janusz-emerytura-16x9.mp4");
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
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", full16x9,
]);

const makeAspect = async (name, w, h, start, len) => {
  const out = path.join(outDir, `janusz-emerytura-${name}.mp4`);
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-ss", start, "-t", String(len), "-i", full16x9,
    "-filter_complex",
    `[0:v]split=2[bg][fg];[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=24:6[bgb];[fg]scale=${w}:-2[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,format=yuv420p[vout]`,
    "-map", "[vout]", "-map", "0:a:0",
    "-c:v", "libx264", "-preset", "medium", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
    out,
  ]);
  return out;
};

await Promise.all([
  makeAspect("9x16-30s", 1080, 1920, "00:00:15", 30),
  makeAspect("4x5", 1080, 1350, "00:00:15", 45),
  makeAspect("1x1", 1080, 1080, "00:00:15", 45),
]);

console.log("5/5 Publikacja na YouTube (privacyStatus: public)...");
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
      title: `${meta.title} | Piosenka na emeryturę dla Janusza`,
      description:
        "Wspaniałej i radosnej emerytury, Januszu! Czas bez budzika, na własnych zasadach!\n\nZamów spersonalizowaną piosenkę na dowolną okazję: https://stolatci.pl\nNie składaj życzeń. Zaśpiewaj je!",
      tags: ["StoLatCi", "piosenka na emeryturę", "emerytura", "życzenia", "Janusz"],
      categoryId: "10",
      defaultLanguage: "pl",
    },
    status: {
      privacyStatus: "public",
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
    },
  },
  media: {
    mimeType: "video/mp4",
    body: createReadStream(full16x9),
  },
});

console.log("YT_UPLOADED_ID:", uploadRes.data.id);
console.log("YT_URL:", `https://www.youtube.com/watch?v=${uploadRes.data.id}`);
