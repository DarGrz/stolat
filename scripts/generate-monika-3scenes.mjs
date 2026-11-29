// Generate 3 matching Pixar 3D scenes with Gemini Omni, chain into seamless loop, and render with monika.mp3 + monika-kartka.png
// Usage: node --env-file=.env.local scripts/generate-monika-3scenes.mjs
import { GoogleGenAI } from "@google/genai";
import { writeFile } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) throw new Error("Missing GEMINI_API_KEY");

const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });
const model = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";

const styleBible =
  "Consistent Pixar 3D animation style, warm golden-hour sunlight, cozy modern Polish living room with wooden floor and cream sofa, 16:9 widescreen, smooth gentle camera, no text, no subtitles, no watermarks. Exactly 5 seconds long.";

const scenes = [
  {
    file: "monika-s1.mp4",
    prompt: `${styleBible} Scene 1: Cheerful smiling brunette woman Monika in a pastel cardigan playfully dancing with a fluffy feather duster as magical golden sparkles appear on the spotless table and shining floor.`,
  },
  {
    file: "monika-s2.mp4",
    prompt: `${styleBible} Scene 2: The same cheerful brunette woman Monika and her warm smiling mother-in-law Ewa (stylish silver-blonde woman in a cream blouse) standing side by side in the same sunlit living room, clinking coffee mugs together and winking playfully while admiring the spotless room.`,
  },
  {
    file: "monika-s3.mp4",
    prompt: `${styleBible} Scene 3: The same living room now decorated with gold and navy balloons; Monika and her mother-in-law Ewa smiling together around a glowing birthday cake with lit candles as gentle golden confetti falls.`,
  },
];

console.log("1/3 Równoległe generowanie 3 pasujących scen (Gemini Omni)...");
const scenePaths = await Promise.all(
  scenes.map(async (s, idx) => {
    const interaction = await aiOmni.interactions.create({
      model,
      input: [{ type: "text", text: s.prompt }],
    });
    console.log(`Scena ${idx + 1} usage:`, JSON.stringify(interaction.usage));
    const data = interaction.output_video?.data;
    if (!data) throw new Error(`Brak wideo dla sceny ${idx + 1}`);
    const p = path.join(outDir, s.file);
    await writeFile(p, Buffer.from(data, "base64"));
    return p;
  })
);

console.log("2/3 Łączenie 3 scen w bezszwową sekwencję pętli...");
const durs = await Promise.all(
  scenePaths.map(async (p) => {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p,
    ]);
    return Number.parseFloat(stdout.trim());
  })
);
const fade = 0.8;
const o1 = (durs[0] - fade).toFixed(2);
const o2 = (durs[0] - fade + durs[1] - fade).toFixed(2);

const combinedRaw = path.join(outDir, "monika-3scenes-raw.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-i", scenePaths[0],
  "-i", scenePaths[1],
  "-i", scenePaths[2],
  "-filter_complex",
  [
    "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v0]",
    "[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v1]",
    "[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v2]",
    `[v0][v1]xfade=transition=fade:duration=${fade}:offset=${o1}[va]`,
    `[va][v2]xfade=transition=fade:duration=${fade}:offset=${o2}[vout]`,
  ].join(";"),
  "-map", "[vout]", "-an", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart",
  combinedRaw,
]);

const combinedLoop = path.join(outDir, "monika-3scenes-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [
  combinedRaw,
  combinedLoop,
  "1.0",
]);

console.log("3/3 Montaż finalnego teledysku 1080p z kartką i piosenką Moniki...");
const cardPath = path.join(outDir, "monika-kartka.png");
const mp3Path = path.join(outDir, "monika.mp3");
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

const finalPath = path.join(outDir, "monika-3sceny-teledysk.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-loop", "1", "-t", String(introDur), "-i", cardPath,
  "-stream_loop", "-1", "-i", combinedLoop,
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
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
  finalPath,
]);

const { stdout: probeOut } = await execFileAsync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration,size", "-of", "default=nw=1", finalPath,
]);
console.log("GOTOWE:", finalPath);
console.log(probeOut.trim());
