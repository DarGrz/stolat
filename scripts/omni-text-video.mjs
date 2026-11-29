// Text-to-video with Gemini Omni Flash (no keyframe). Usage:
//   node --env-file=.env.local scripts/omni-text-video.mjs "<prompt>" <out.mp4>
// WARNING: triggers ONE paid generation.
import { GoogleGenAI } from "@google/genai";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

const [prompt, out] = process.argv.slice(2);
if (!prompt || !out) {
  console.error('Użycie: node --env-file=.env.local scripts/omni-text-video.mjs "<prompt>" <out.mp4>');
  process.exit(1);
}
const model = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });

const t0 = Date.now();
const interaction = await ai.interactions.create({
  model,
  input: [{ type: "text", text: prompt }],
});
console.log(`Gotowe po ${((Date.now() - t0) / 1000).toFixed(1)}s, status: ${interaction.status}`);
console.log("usage:", JSON.stringify(interaction.usage));
const video = interaction.output_video;
if (!video?.data) {
  console.error("Brak wideo:", JSON.stringify(interaction).slice(0, 800));
  process.exit(1);
}
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, Buffer.from(video.data, "base64"));
console.log("Zapisano", out);
