// Smoke test for Vertex AI Veo. Usage: node --env-file=.env.local scripts/test-veo.mjs
// WARNING: this triggers ONE paid Veo generation (~8s clip).
import { GoogleGenAI } from "@google/genai";
import { readFile, mkdir, writeFile } from "fs/promises";

const project = process.env.GOOGLE_CLOUD_PROJECT;
const location = process.env.GOOGLE_CLOUD_LOCATION || "us-central1";
const model = process.env.VEO_MODEL || "veo-2.0-generate-001";

if (!project) {
  console.error("Brak GOOGLE_CLOUD_PROJECT w .env.local");
  process.exit(1);
}

const ai = new GoogleGenAI({ vertexai: true, project, location });
const imageBytes = (await readFile("public/demos/darek-passat.png")).toString("base64");
const keyframe = { imageBytes, mimeType: "image/jpeg" };

console.log(`Veo model: ${model}, region: ${location}`);
let op = await ai.models.generateVideos({
  model,
  source: {
    prompt:
      "A silver Volkswagen Passat station wagon driving along a coastal road at golden hour, gentle camera, seamless loop, first and last frame identical, no text.",
    image: keyframe,
  },
  config: { numberOfVideos: 1, aspectRatio: "16:9", durationSeconds: 8, lastFrame: keyframe },
});
console.log("Operation:", op.name);

while (!op.done) {
  await new Promise((r) => setTimeout(r, 10000));
  op = await ai.operations.getVideosOperation({ operation: op });
  console.log("...czekam, done =", op.done);
}

if (op.error) {
  console.error("Veo error:", JSON.stringify(op.error));
  process.exit(1);
}
const video = op.response?.generatedVideos?.[0]?.video;
if (!video?.videoBytes) {
  console.error("Brak videoBytes:", JSON.stringify(op.response)?.slice(0, 500));
  process.exit(1);
}
await mkdir("public/demos", { recursive: true });
await writeFile("public/demos/darek-passat-veo.mp4", Buffer.from(video.videoBytes, "base64"));
console.log("Zapisano public/demos/darek-passat-veo.mp4");
