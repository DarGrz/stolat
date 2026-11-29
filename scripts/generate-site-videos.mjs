import { GoogleGenAI } from "@google/genai";
import { writeFile } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) throw new Error("Missing GEMINI_API_KEY");

const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });
const omniModel = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
const imgDir = "/Users/dargrz/Projekty/stolatci.pl/public/images";

const BRAND_BIBLE =
  "Consistent StoLatCi.pl Pixar 3D animation style, deep navy blue (#0F2238) and warm gold (#D8B06A / #FFE0A2) accents with soft golden bokeh lighting, central composition, stable camera, NO text, NO watermarks.";

const DEMOS = [
  {
    slug: "andrzej",
    card: path.join(imgDir, "andrzej.jpg"),
    mp3: path.join(outDir, "demo-andrzej.mp3"),
    outMp4: path.join(outDir, "demo-andrzej.mp4"),
    scenes: [
      "50-year-old smiling Polish man hiking in sunny Tatra mountains at golden hour, warm navy jacket, golden light.",
      "Celebratory mountain lodge table with warm tea, birthday cake with glowing golden candles and subtle navy-gold balloons.",
      "Happy hiker raising a festive mug at a scenic mountain viewpoint at sunset with warm golden bokeh.",
    ],
  },
  {
    slug: "mama",
    card: path.join(imgDir, "ogrod.jpg"),
    mp3: path.join(outDir, "demo-mama.mp3"),
    outMp4: path.join(outDir, "demo-mama.mp4"),
    scenes: [
      "Warm sunlit garden full of blooming pink roses and golden afternoon light, gentle breeze.",
      "Elegant wooden garden table with a bouquet of pink roses, delicate porcelain tea set and warm golden candles.",
      "Celebratory birthday cake surrounded by fresh flowers and soft golden bokeh lights in a cozy garden.",
    ],
  },
  {
    slug: "tata",
    card: path.join(imgDir, "auto.jpg"),
    mp3: path.join(outDir, "demo-tata.mp3"),
    outMp4: path.join(outDir, "demo-tata.mp4"),
    scenes: [
      "Classic shiny navy-blue vintage car driving smoothly along a sunlit scenic countryside road at golden hour.",
      "Smiling father in a neat jacket standing proudly beside a classic navy car with warm golden sunlight.",
      "Festive evening celebration near a classic car with warm golden string lights and birthday cake.",
    ],
  },
  {
    slug: "przyjaciel",
    card: path.join(imgDir, "thumb-przyjaciel.jpg"),
    mp3: path.join(outDir, "demo-przyjaciel.mp3"),
    outMp4: path.join(outDir, "demo-przyjaciel.mp4"),
    scenes: [
      "Two cheerful adult friends raising golden glasses in a celebratory toast in a cozy navy-and-gold decorated room.",
      "Festive party table with golden confetti, balloons, warm bokeh lights and a birthday cake with candles.",
      "Joyful celebration scene with warm golden sparklers and cheerful festive atmosphere in navy and gold.",
    ],
  },
];

async function probeDuration(filePath) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath,
  ]);
  return Number.parseFloat(stdout.trim());
}

async function buildOneVideo(demo) {
  console.log(`[${demo.slug}] Generating 3 Omni scenes...`);
  const scenePaths = await Promise.all(
    demo.scenes.map(async (prompt, idx) => {
      const interaction = await aiOmni.interactions.create({
        model: omniModel,
        input: [{ type: "text", text: `${prompt} Exactly 5 seconds long. ${BRAND_BIBLE}` }],
      });
      const data = interaction.output_video?.data;
      if (!data) throw new Error(`Missing video data for ${demo.slug} s${idx + 1}`);
      const p = path.join(outDir, `demo-${demo.slug}-s${idx + 1}.mp4`);
      await writeFile(p, Buffer.from(data, "base64"));
      return p;
    })
  );

  const durs = await Promise.all(scenePaths.map(probeDuration));
  const fade = 0.7;
  const off1 = (durs[0] - fade).toFixed(2);
  const off2 = (durs[0] - fade + durs[1] - fade).toFixed(2);

  const raw3 = path.join(outDir, `demo-${demo.slug}-3s-raw.mp4`);
  const loop3 = path.join(outDir, `demo-${demo.slug}-loop.mp4`);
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
    "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "20", loop3,
  ]);

  const audioDur = await probeDuration(demo.mp3);
  const introDur = 3.0;
  const outroDur = 3.0;
  const midDur = Math.max(4, audioDur - introDur - outroDur + fade * 2);
  const mOff1 = (introDur - fade).toFixed(2);
  const mOff2 = (introDur - fade + midDur - fade).toFixed(2);

  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-loop", "1", "-t", String(introDur), "-i", demo.card,
    "-stream_loop", "-1", "-i", loop3,
    "-loop", "1", "-t", String(outroDur), "-i", demo.card,
    "-i", demo.mp3,
    "-filter_complex",
    [
      "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,fade=t=in:st=0:d=0.5[intro]",
      `[1:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
      "[2:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p,fade=t=out:st=2.3:d=0.7[outro]",
      `[intro][mid]xfade=transition=fade:duration=${fade}:offset=${mOff1}[v1]`,
      `[v1][outro]xfade=transition=fade:duration=${fade}:offset=${mOff2}[vout]`,
    ].join(";"),
    "-map", "[vout]", "-map", "3:a:0",
    "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", demo.outMp4,
  ]);

  console.log(`[${demo.slug}] DONE -> ${demo.outMp4}`);
  return demo.outMp4;
}

const out = [];
for (const demo of DEMOS) {
  out.push(await buildOneVideo(demo));
}
console.log("ALL_DEMO_VIDEOS_DONE:", JSON.stringify(out));
