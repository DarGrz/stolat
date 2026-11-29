import { GoogleGenAI } from "@google/genai";
import { google } from "googleapis";
import sharp from "sharp";
import { createReadStream } from "fs";
import { writeFile, mkdir } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) throw new Error("Missing GEMINI_API_KEY");

const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });
const omniModel = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
await mkdir(outDir, { recursive: true });

const BRAND_BIBLE =
  "Consistent StoLatCi.pl Pixar 3D animation style, deep navy blue (#0F2238) and warm gold (#D8B06A / #FFE0A2) accents with soft golden bokeh lighting, central composition, stable camera, STRICTLY NO people, NO humans, NO faces, NO hands, NO silhouettes, NO text, NO watermarks.";

const DEMOS = [
  {
    slug: "andrzej",
    recipientName: "Andrzeju",
    ageLabel: "50. URODZINY",
    occasionLabel: "URODZINY",
    senderLabel: "Kasi i Marka",
    mp3: path.join(outDir, "demo-andrzej.mp3"),
    scenes: [
      "Luxury white and gold 50th birthday cake with glowing golden candles on a wooden table in front of sunny Tatra mountains at golden hour, navy and gold balloons beside it.",
      "Two crystal champagne flutes with rising golden bubbles next to a festive cake, golden confetti and warm mountain lodge candlelight.",
      "Celebratory navy and gold balloons floating gently above fresh flowers and glowing candles with warm golden sunset bokeh.",
    ],
    seo16x9Title: "Sto lat, Andrzeju! 🎂 Piosenka na 50. Urodziny | Życzenia Muzyczne StoLatCi.pl",
    seoShortTitle: "Sto lat, Andrzeju! 🎂 Piosenka na 50. urodziny z imieniem #Shorts #StoLat",
    seoDescription: [
      "Wyjątkowa piosenka na 50. urodziny dla Andrzeja! 🎶🎂",
      "Szukasz oryginalnego prezentu na urodziny, imieniny lub rocznicę? Na StoLatCi.pl zamówisz spersonalizowaną piosenkę z imieniem solenizanta i animowanym teledyskiem w 100% po polsku!",
      "",
      "👉 Zamów własną piosenkę z życzeniami: https://stolatci.pl",
      "",
      "Dlaczego piosenka z imieniem to najlepszy prezent?",
      "✅ Zawiera imię solenizanta i wybrane szczegóły (np. 50. urodziny, od kogo są życzenia)",
      "✅ Wesoły polski folk-pop biesiadny – refren od pierwszej sekundy",
      "✅ Gotowy teledysk Full HD 16:9, formaty na Shorts/Reels 9:16 i 1:1 oraz plik MP3",
      "",
      "#StoLat #PiosenkaNaUrodziny #ŻyczeniaUrodzinowe #50Urodziny #PrezentNaUrodziny #PiosenkaZImieniem #Andrzej #StoLatCi",
    ].join("\n"),
    tags: [
      "piosenka na urodziny",
      "sto lat Andrzeju",
      "życzenia urodzinowe piosenka",
      "prezent na 50 urodziny",
      "personalizowana piosenka",
      "piosenka z imieniem",
      "śpiewane życzenia",
      "StoLatCi",
    ],
  },
  {
    slug: "mama",
    recipientName: "Mamo",
    ageLabel: "",
    occasionLabel: "URODZINY",
    senderLabel: "Kochających Dzieci",
    mp3: path.join(outDir, "demo-mama.mp3"),
    scenes: [
      "Lush sunlit garden table with a rich bouquet of pink and cream roses, warm golden afternoon light and soft bokeh.",
      "Elegant white floral birthday cake with lit golden candles surrounded by pink roses and delicate porcelain tea cups.",
      "Two crystal champagne glasses beside blooming roses, golden and cream balloons and floating warm golden sparkles.",
    ],
    seo16x9Title: "Sto lat, Mamo! 🌹 Piosenka na Urodziny dla Mamy | Życzenia Muzyczne StoLatCi.pl",
    seoShortTitle: "Sto lat, Mamo! 🌹 Najpiękniejsze muzyczne życzenia dla Mamy #Shorts #StoLat",
    seoDescription: [
      "Wzruszająca i radosna piosenka urodzinowa dla Mamy! 🌹🎶",
      "Podaruj Mamie prezent, który wywoła uśmiech i wzruszenie – spersonalizowaną piosenkę z teledyskiem stworzoną specjalnie dla niej.",
      "",
      "👉 Zamów piosenkę dla Mamy na StoLatCi.pl: https://stolatci.pl",
      "",
      "✅ Piosenka po polsku w ciepłym stylu folk-pop",
      "✅ Piękny teledysk z dedykacją i życzeniami",
      "✅ Idealna niespodzianka na Urodziny, Imieniny lub Dzień Mamy",
      "",
      "#StoLatMamo #ŻyczeniaDlaMamy #PiosenkaDlaMamy #PrezentDlaMamy #PiosenkaNaUrodziny #StoLatCi",
    ].join("\n"),
    tags: [
      "piosenka dla mamy",
      "sto lat mamo",
      "życzenia dla mamy piosenka",
      "prezent dla mamy na urodziny",
      "personalizowana piosenka",
      "śpiewane życzenia dla mamy",
      "StoLatCi",
    ],
  },
  {
    slug: "tata",
    recipientName: "Tato",
    ageLabel: "",
    occasionLabel: "IMIENINY",
    senderLabel: "Rodziny",
    mp3: path.join(outDir, "demo-tata.mp3"),
    scenes: [
      "Classic shiny navy-blue vintage car parked along a sunlit golden-hour scenic road with warm golden bokeh and festive balloons.",
      "Celebratory table in deep navy and gold with a frosted cake, glowing golden candles and two sparkling champagne flutes.",
      "Golden and navy balloons beside a classic vintage car headlight, flowers and warm festive golden sparkles at dusk.",
    ],
    seo16x9Title: "Sto lat, Tato! 🚗 Piosenka na Imieniny i Urodziny dla Taty | StoLatCi.pl",
    seoShortTitle: "Sto lat, Tato! 🚗 Piosenka z życzeniami dla Taty #Shorts #Imieniny #StoLat",
    seoDescription: [
      "Wyjątkowa piosenka na imieniny i urodziny dla Taty! 🎶🚗",
      "Zaskocz Tatę osobistą piosenką o jego pasjach i pięknym teledyskiem z dedykacją!",
      "",
      "👉 Stwórz piosenkę dla Taty: https://stolatci.pl",
      "",
      "✅ Personalizowany tekst i tytuł z imieniem",
      "✅ Refren od pierwszej sekundy – gotowy do wspólnego śpiewania",
      "✅ Teledysk Full HD 16:9 + Short 9:16 + MP3 do pobrania",
      "",
      "#StoLatTato #ŻyczeniaDlaTaty #PiosenkaDlaTaty #Imieniny #PrezentDlaTaty #StoLatCi",
    ].join("\n"),
    tags: [
      "piosenka dla taty",
      "sto lat tato",
      "życzenia na imieniny dla taty",
      "prezent dla taty",
      "personalizowana piosenka",
      "śpiewane życzenia",
      "StoLatCi",
    ],
  },
];

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function buildOverlayPng({ width, height, recipientName, occasionLabel, ageLabel, senderLabel, outPath }) {
  const topLabel = escapeXml([ageLabel, occasionLabel].filter(Boolean).join(" · ").toUpperCase());
  const mainTitle = escapeXml(`Sto lat, ${recipientName}!`);
  const bottomLabel = senderLabel ? escapeXml(`Życzenia od: ${senderLabel}`) : "";

  const boxW = Math.round(width * 0.72);
  const boxH = Math.round(height * (height > width ? 0.22 : bottomLabel ? 0.34 : 0.27));
  const boxX = Math.round((width - boxW) / 2);
  const boxY = Math.round(height * (height > width ? 0.36 : 0.19));
  const cx = Math.round(width / 2);

  const topFont = Math.round(Math.min(width, height) * 0.03);
  const titleFont = Math.round(Math.min(width, height) * (mainTitle.length > 20 ? 0.068 : 0.082));
  const bottomFont = Math.round(Math.min(width, height) * 0.032);

  const topY = boxY + Math.round(boxH * 0.26);
  const titleY = boxY + Math.round(boxH * (bottomLabel ? 0.57 : 0.68));
  const lineY = boxY + Math.round(boxH * 0.68);
  const bottomY = boxY + Math.round(boxH * 0.85);

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#091829" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#122a45" stop-opacity="0.78"/>
      </linearGradient>
      <linearGradient id="goldText" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff2c8"/>
        <stop offset="55%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#d8b06a"/>
      </linearGradient>
    </defs>
    <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="28" fill="url(#cardBg)" stroke="#d8b06a" stroke-width="2.5"/>
    <text x="${cx}" y="${topY}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${topFont}" font-weight="700" letter-spacing="3" fill="#d8b06a">${topLabel}</text>
    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-size="${titleFont}" font-weight="700" fill="url(#goldText)">${mainTitle}</text>
    ${
      bottomLabel
        ? `<line x1="${cx - Math.round(boxW * 0.22)}" y1="${lineY}" x2="${cx + Math.round(boxW * 0.22)}" y2="${lineY}" stroke="#d8b06a" stroke-opacity="0.55" stroke-width="1.5"/>
           <text x="${cx}" y="${bottomY}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${bottomFont}" font-weight="600" fill="#f8f6f2">${bottomLabel}</text>`
        : ""
    }
  </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(outPath);
  return outPath;
}

async function probeDuration(filePath) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath,
  ]);
  return Number.parseFloat(stdout.trim());
}

const oauth2 = new google.auth.OAuth2(
  process.env.YOUTUBE_CLIENT_ID,
  process.env.YOUTUBE_CLIENT_SECRET,
  "http://localhost:3000/api/oauth/youtube/callback"
);
oauth2.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
const yt = google.youtube({ version: "v3", auth: oauth2 });

async function uploadYt({ title, description, tags, filePath }) {
  const res = await yt.videos.insert({
    part: ["snippet", "status"],
    requestBody: {
      snippet: {
        title: title.slice(0, 100),
        description: description.slice(0, 5000),
        tags,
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
      body: createReadStream(filePath),
    },
  });
  return res.data.id;
}

const results = [];

for (const demo of DEMOS) {
  console.log(`[${demo.slug}] 1/4 Generating 3 no-people Omni scenes...`);
  const scenePaths = await Promise.all(
    demo.scenes.map(async (prompt, idx) => {
      const interaction = await aiOmni.interactions.create({
        model: omniModel,
        input: [{ type: "text", text: `${prompt} Exactly 5 seconds long. ${BRAND_BIBLE}` }],
      });
      const data = interaction.output_video?.data;
      if (!data) throw new Error(`Missing Omni video for ${demo.slug} s${idx + 1}`);
      const p = path.join(outDir, `demo-${demo.slug}-np-s${idx + 1}.mp4`);
      await writeFile(p, Buffer.from(data, "base64"));
      return p;
    })
  );

  console.log(`[${demo.slug}] 2/4 Building clean base loop...`);
  const durs = await Promise.all(scenePaths.map(probeDuration));
  const fade = 0.7;
  const off1 = (durs[0] - fade).toFixed(2);
  const off2 = (durs[0] - fade + durs[1] - fade).toFixed(2);
  const raw3 = path.join(outDir, `demo-${demo.slug}-np-raw3.mp4`);
  const loopPath = path.join(outDir, `demo-${demo.slug}-np-loop.mp4`);

  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-i", scenePaths[0], "-i", scenePaths[1], "-i", scenePaths[2],
    "-filter_complex",
    [
      "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v0]",
      "[1:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v1]",
      "[2:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v2]",
      `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${off1}[vx1]`,
      `[vx1][v2]xfade=transition=fade:duration=${fade}:offset=${off2}[vout]`,
    ].join(";"),
    "-map", "[vout]", "-an", "-c:v", "libx264", "-crf", "20", raw3,
  ]);
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error", "-i", raw3,
    "-filter_complex", "[0:v]reverse[r];[0:v][r]concat=n=2:v=1:a=0[v]",
    "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "20", loopPath,
  ]);

  console.log(`[${demo.slug}] 3/4 Rendering 16:9 + 9:16 Short (22s) with centered Polish overlay...`);
  const full16x9 = path.join(outDir, `demo-${demo.slug}.mp4`);
  const short9x16 = path.join(outDir, `demo-${demo.slug}-short-9x16.mp4`);
  const ov16x9 = await buildOverlayPng({
    width: 1280,
    height: 720,
    recipientName: demo.recipientName,
    occasionLabel: demo.occasionLabel,
    ageLabel: demo.ageLabel,
    senderLabel: demo.senderLabel,
    outPath: path.join(outDir, `demo-${demo.slug}-ov16x9.png`),
  });
  const ov9x16 = await buildOverlayPng({
    width: 1080,
    height: 1920,
    recipientName: demo.recipientName,
    occasionLabel: demo.occasionLabel,
    ageLabel: demo.ageLabel,
    senderLabel: demo.senderLabel,
    outPath: path.join(outDir, `demo-${demo.slug}-ov9x16.png`),
  });

  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-stream_loop", "-1", "-i", loopPath,
    "-i", demo.mp3,
    "-i", ov16x9,
    "-filter_complex", "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p[vb];[vb][2:v]overlay=0:0[vo]",
    "-map", "[vo]", "-map", "1:a:0",
    "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", full16x9,
  ]);

  // 22s YouTube Short (optimal completion & loop rate for Shorts, capturing full opening chorus from 0:00)
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-stream_loop", "-1", "-i", loopPath,
    "-t", "22", "-i", demo.mp3,
    "-i", ov9x16,
    "-filter_complex", "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vb];[vb][2:v]overlay=0:0[vo]",
    "-map", "[vo]", "-map", "1:a:0",
    "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", short9x16,
  ]);

  console.log(`[${demo.slug}] 4/4 Uploading 16:9 + 9:16 Short to YouTube (public)...`);
  const id16x9 = await uploadYt({
    title: demo.seo16x9Title,
    description: demo.seoDescription,
    tags: demo.tags,
    filePath: full16x9,
  });
  const idShort = await uploadYt({
    title: demo.seoShortTitle,
    description: demo.seoDescription,
    tags: [...demo.tags, "Shorts", "YouTubeShorts"],
    filePath: short9x16,
  });

  results.push({
    slug: demo.slug,
    full16x9Url: `https://www.youtube.com/watch?v=${id16x9}`,
    short9x16Url: `https://www.youtube.com/shorts/${idShort}`,
  });
  console.log(`[${demo.slug}] UPLOADED:`, results[results.length - 1]);
}

console.log("ALL_3_DEMOS_AND_SHORTS_UPLOADED:", JSON.stringify(results, null, 2));
