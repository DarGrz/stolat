// Full E2E test: Gabi's Birthday (5x5s Omni, 16:9 + 9:16 cards, 3s-loop Reels, Suno V4_5, FFmpeg, YouTube public upload, SMTP email to d.grzegorczyk@outlook.com)
// Usage: node --env-file=.env.local scripts/generate-gabi-urodziny.mjs
import { GoogleGenAI, Type } from "@google/genai";
import { google } from "googleapis";
import nodemailer from "nodemailer";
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
  "Consistent StoLatCi.pl Pixar 3D animation style, deep navy blue (#0F2238) and warm gold (#D8B06A / #FFE0A2) accents with soft golden bokeh lighting, central subject composition, stable camera, NO children or spouse depicted, NO text, NO watermarks.";

console.log("1/6 Generowanie tekstu i 5 scen na urodziny Gabi (Gemini)...");
const textRes = await aiText.models.generateContent({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  contents:
    'Wygeneruj pełny tekst piosenki (docelowo 2:45-3:25) na urodziny dla Gabi (odmiana: Gabi). Nastrój: wesoła, ciepła, radosna. Nie wymyślaj dzieci ani męża.',
  config: {
    systemInstruction: [
      "Jesteś polskim autorem piosenek okolicznościowych StoLatCi.pl.",
      "Napisz radosną, ciepłą piosenkę urodzinową dla Gabi.",
      "Nigdy nie wymyślaj dzieci, męża ani rodziny, jeśli nie podano ich w danych.",
      "Struktura obowiązkowa (28-36 wersów, na pełne ~3 minuty): [Intro], [Verse 1] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Verse 2] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Bridge] (4 wersy), [Instrumental Solo], [Final Chorus] (4-6 wersów), [Outro].",
      "Pole musicPrompt po angielsku: upbeat cheerful Polish pop-dance birthday song, warm acoustic guitar, piano, bright synth sparkles, 124 BPM, warm Polish vocals, catchy singalong chorus.",
      `Wygeneruj 5 spójnych scen po angielsku (scene1Prompt..scene5Prompt) w stałej palecie StoLatCi.pl (${BRAND_BIBLE}), przedstawiających radosną Gabi świętującą urodziny w słonecznym, przytulnym wnętrzu z granatowo-złotymi balonami, w 5. scenie piękny biały tort ze złotymi świeczkami i toast szampanem.`,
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

console.log("2/6 Równolegle: Kartki 16:9 + 9:16 (PL) + Muzyka (Kie/Suno) + 5 scen po 5s (Omni)...");
const cardPromptBase =
  'A luxury celebratory Pixar 3D birthday card on a deep navy blue (#0F2238) background with warm golden bokeh lights. Gold and navy balloons, a white frosted birthday cake with golden lit candles, and two crystal champagne flutes clinking. Centered in clean golden 3D lettering ONLY: "Sto Lat, Gabi!" and smaller subtitle below: "Wszystkiego najlepszego z okazji urodzin!". ALL visible text, cake toppers, and lettering MUST be strictly in Polish ONLY. NEVER write "Happy Birthday" or any English words. No hanging banners, no children.';

const genCard = async (aspectRatio, filename) => {
  const res = await aiText.models.generateContent({
    model: "gemini-3.1-flash-image",
    contents: `${cardPromptBase} Framed cleanly for ${aspectRatio} aspect ratio.`,
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
  });
  const part = (res.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part) throw new Error(`Brak obrazka kartki ${aspectRatio}`);
  const p = path.join(outDir, filename);
  await writeFile(p, Buffer.from(part.inlineData.data, "base64"));
  return p;
};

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
      const mp3Path = path.join(outDir, "gabi-urodziny.mp3");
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
    input: [{ type: "text", text: `${prompt} Exactly 5 seconds long. ${BRAND_BIBLE}` }],
  });
  console.log(`Omni scena ${idx + 1} usage:`, JSON.stringify(interaction.usage));
  const data = interaction.output_video?.data;
  if (!data) throw new Error(`Brak wideo dla sceny ${idx + 1}`);
  const p = path.join(outDir, `gabi-urodziny-s${idx + 1}.mp4`);
  await writeFile(p, Buffer.from(data, "base64"));
  return p;
});

const [card16x9Path, card9x16Path, mp3Path, ...scenePaths] = await Promise.all([
  genCard("16:9", "gabi-urodziny-kartka-16x9.png"),
  genCard("9:16", "gabi-urodziny-kartka-9x16.png"),
  musicPromise,
  ...videoPromises,
]);

console.log("3/6 Łączenie 5 scen po 5s w bezszwową pętlę...");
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

const fiveRaw = path.join(outDir, "gabi-urodziny-5scenes-raw.mp4");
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

const loopPath = path.join(outDir, "gabi-urodziny-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [fiveRaw, loopPath, "1.0"]);

console.log("4/6 Montaż 16:9 Full HD + Reels 9:16 (z 3s animacji kartki 9:16)...");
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

const full16x9 = path.join(outDir, "gabi-urodziny-16x9.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-loop", "1", "-t", String(introDur), "-i", card16x9Path,
  "-stream_loop", "-1", "-i", loopPath,
  "-loop", "1", "-t", String(outroDur), "-i", card16x9Path,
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

const reelsLoop3s = path.join(outDir, "gabi-reels-3s.mp4");
const reels9x16 = path.join(outDir, "gabi-urodziny-reels-9x16.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error", "-loop", "1", "-t", "3", "-i", card9x16Path,
  "-vf", "scale=1200:-1,zoompan=z='1+0.035*sin(PI*on/90)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=1080x1920:fps=30,format=yuv420p",
  "-an", "-c:v", "libx264", "-crf", "18", reelsLoop3s,
]);
await execFileAsync("ffmpeg", [
  "-y", "-v", "error", "-stream_loop", "-1", "-i", reelsLoop3s,
  "-ss", "00:00:15", "-t", "30", "-i", mp3Path,
  "-map", "0:v:0", "-map", "1:a:0",
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", reels9x16,
]);

console.log("5/6 Publikacja na YouTube (privacyStatus: public)...");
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
      title: `${meta.title} | Piosenka urodzinowa dla Gabi`,
      description:
        "Wszystkiego najlepszego z okazji urodzin, Gabi!\n\nZamów spersonalizowaną piosenkę na prezent: https://stolatci.pl\nNie składaj życzeń. Zaśpiewaj je!",
      tags: ["StoLatCi", "piosenka urodzinowa", "urodziny", "Gabi", "życzenia"],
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

const videoId = uploadRes.data.id;
const ytUrl = `https://www.youtube.com/watch?v=${videoId}`;
console.log("YT_URL:", ytUrl);

if (videoId) {
  try {
    await yt.thumbnails.set({
      videoId,
      media: {
        mimeType: "image/png",
        body: createReadStream(card16x9Path),
      },
    });
    console.log("YT_THUMBNAIL_SET: ok");
  } catch (thumbErr) {
    console.warn("YT_THUMBNAIL_WARN:", thumbErr?.message || thumbErr);
  }
}

console.log("6/6 Wysyłka czystego e-maila na d.grzegorczyk@outlook.com...");
const port = Number(process.env.SMTP_PORT || 465);
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port,
  secure: port === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const orderUrl = "https://stolatci.pl/zamowienie/demo-gabi-urodziny";
const emailInfo = await transporter.sendMail({
  from: `StoLatCi.pl <${process.env.SMTP_USER}>`,
  replyTo: process.env.SMTP_USER,
  to: "d.grzegorczyk@outlook.com",
  subject: `Twoja piosenka „${meta.title}” jest gotowa!`,
  html: `<!doctype html><html lang="pl"><body style="margin:0;padding:20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a;background:#ffffff;"><div style="max-width:560px;margin:0 auto;"><p>Cześć!</p><p>Twoja piosenka <strong>„${meta.title}”</strong> dla <strong>Gabi</strong> jest już gotowa.</p><p>Teledysk na YouTube:<br><a href="${ytUrl}" style="color:#0f2238;font-weight:700;">${ytUrl}</a></p><p>Pliki do pobrania (MP3, MP4 16:9 oraz Reels 9:16):<br><a href="${orderUrl}" style="color:#0f2238;font-weight:700;">${orderUrl}</a></p><p style="font-size:13px;color:#555555;">Pliki na stronie zamówienia są dostępne do pobrania przez 10 dni.</p><p style="margin:24px 0 0;font-size:13px;color:#555555;">Pozdrawiamy,<br><strong>StoLatCi.pl</strong> · <a href="mailto:spiewam@stolatci.pl" style="color:#0f2238;">spiewam@stolatci.pl</a></p></div></body></html>`,
});
console.log("EMAIL_SENT_TO_OUTLOOK:", emailInfo.messageId);
