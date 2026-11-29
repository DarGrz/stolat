// Smoke test: Gemini Omni Flash video via Interactions API (Gemini API key, no Vertex).
// Usage: node --env-file=.env.local scripts/test-omni-video.mjs
// WARNING: triggers ONE paid generation.
import { GoogleGenAI } from "@google/genai";
import { readFile, writeFile, mkdir } from "fs/promises";

const model = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });
const image = (await readFile("public/demos/darek-passat.png")).toString("base64");

console.log("Model:", model);
const t0 = Date.now();
const interaction = await ai.interactions.create({
  model,
  input: [
    {
      type: "text",
      text:
        "Animate this image into a seamless 8 second 16:9 loop. The silver Passat station wagon drives along the coastal road, gentle parallax, waves moving, sun glowing. The final frame must match the first frame exactly so the video loops. Stable camera, no text, no subtitles.",
    },
    { type: "image", data: image, mime_type: "image/jpeg" },
  ],
});

console.log(`Odpowiedź po ${((Date.now() - t0) / 1000).toFixed(1)}s, status:`, interaction.status);
console.log("Klucze odpowiedzi:", Object.keys(interaction));
console.log("usage:", JSON.stringify(interaction.usage));

const video = interaction.output_video ?? interaction.outputs?.find?.((o) => o.type === "video");
if (!video?.data) {
  console.error("Brak wideo. Surowa odpowiedź (ucięta):", JSON.stringify(interaction).slice(0, 1500));
  process.exit(1);
}
await mkdir("public/demos", { recursive: true });
await writeFile("public/demos/darek-passat-omni.mp4", Buffer.from(video.data, "base64"));
console.log("Zapisano public/demos/darek-passat-omni.mp4");
