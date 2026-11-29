import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";

export interface CardGenerationInput {
  recipientName: string;
  occasionLabel: string;
  ageLabel?: string;
  senderLabel?: string;
  hobbies?: string;
  seed?: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
}

const CARD_COMPOSITIONS = [
  "On the left: a white frosted celebration cake with intricate gold filigree and lit golden candles; in the center foreground: two crystal champagne flutes clinking; on the right: navy-and-gold gift boxes with satin ribbons and metallic navy-and-gold balloons.",
  "On the left: a lush bouquet of cream and blush roses in a crystal vase with golden fairy lights; on the right: an elegant celebratory cake with glowing candles and two crystal champagne flutes on a dark wood table, framed by navy and gold balloons.",
  "A grand festive table centerpiece in the lower foreground with a golden champagne bucket, two sparkling flutes, scattered golden star confetti, warm glowing pillar candles, and deep navy-and-gold silk gift boxes under a soft arch of gold and navy balloons.",
  "Cozy luxury evening terrace aesthetic in deep navy and gold: warm glowing lanterns on the left, a delicate floral cake with golden sparklers on the right, fresh white roses in the lower center, and floating golden bokeh lights in the upper background.",
  "Festive celebratory arrangement featuring a sparkling golden cake stand in the lower right, a bouquet of golden-lit roses and navy gift boxes on the left, golden confetti ribbons across a navy table runner, and clear confetti balloons framing the top corners.",
] as const;

const ASPECT_DIMENSIONS: Record<"16:9" | "9:16" | "1:1", { width: number; height: number }> = {
  "16:9": { width: 1280, height: 720 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
};

function pickCompositionIndex(input: CardGenerationInput): number {
  const key = input.seed || `${input.recipientName}:${input.occasionLabel}:${Date.now()}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash % CARD_COMPOSITIONS.length;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildCelebrationCardPrompt(input: CardGenerationInput): string {
  const aspectRatio = input.aspectRatio || "16:9";
  const composition = CARD_COMPOSITIONS[pickCompositionIndex(input)];
  const hobbyHint = input.hobbies
    ? `Add a subtle tasteful decorative accent inspired by: ${input.hobbies}.`
    : "";

  return [
    `A luxury celebratory Pixar 3D background in ${aspectRatio} on a deep navy blue (#0F2238) background with warm golden bokeh lights and subtle golden sparkles.`,
    composition,
    hobbyHint,
    `Leave the upper-middle area clean and softly darkened for centered typography.`,
    `STRICTLY NO text, NO letters, NO numbers, NO words, NO people, NO humans, NO hands, NO faces, NO hanging banners, NO real-world brand logos, NO watermarks.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export async function generateCelebrationCard(
  input: CardGenerationInput
): Promise<{ buffer: Buffer; mimeType: "image/png" }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Brak klucza GEMINI_API_KEY.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const aspectRatio = input.aspectRatio || "16:9";
  const dims = ASPECT_DIMENSIONS[aspectRatio];
  const prompt = buildCelebrationCardPrompt(input);

  const res = await ai.models.generateContent({
    model: "gemini-3.1-flash-image",
    contents: prompt,
    config: {
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio },
    },
  });

  const part = (res.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part?.inlineData?.data) {
    throw new Error("Model obrazów nie zwrócił danych graficznych.");
  }

  const rawBg = Buffer.from(part.inlineData.data, "base64");
  const topLabel = escapeXml(
    [input.ageLabel, input.occasionLabel].filter(Boolean).join(" · ")
  );
  const mainTitle = escapeXml(`Sto Lat, ${input.recipientName}!`);
  const senderText = input.senderLabel
    ? escapeXml(`Życzenia od: ${input.senderLabel}`)
    : "";

  const cx = Math.round(dims.width / 2);
  const centerY = Math.round(dims.height * (dims.height > dims.width ? 0.25 : 0.27));
  const titleFont = Math.round(Math.min(dims.width, dims.height) * (mainTitle.length > 18 ? 0.088 : 0.105));
  const subFont = Math.round(Math.min(dims.width, dims.height) * 0.024);
  const senderFont = Math.round(Math.min(dims.width, dims.height) * 0.026);

  const subY = centerY - Math.round(titleFont * 0.92);
  const titleY = centerY + Math.round(titleFont * 0.25);
  const ornamentY = titleY + Math.round(titleFont * 0.42);
  const senderY = ornamentY + Math.round(titleFont * 0.42);
  const lineHalf = Math.round(dims.width * 0.14);
  const vigRx = Math.round(dims.width * 0.36);
  const vigRy = Math.round(dims.height * (dims.height > dims.width ? 0.15 : 0.21));

  const svg = `<svg width="${dims.width}" height="${dims.height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="softVignette" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#06111e" stop-opacity="0.72"/>
        <stop offset="55%" stop-color="#081725" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#081725" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="goldMetallic" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff8e1"/>
        <stop offset="38%" stop-color="#ffe0a2"/>
        <stop offset="72%" stop-color="#d8b06a"/>
        <stop offset="100%" stop-color="#a86c20"/>
      </linearGradient>
      <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d8b06a" stop-opacity="0"/>
        <stop offset="50%" stop-color="#ffe0a2" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </linearGradient>
      <filter id="luxuryShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="#030912" flood-opacity="0.95"/>
      </filter>
    </defs>

    <!-- Soft invisible vignette behind text (no hard box) -->
    <ellipse cx="${cx}" cy="${centerY}" rx="${vigRx}" ry="${vigRy}" fill="url(#softVignette)"/>

    <!-- Occasion label with flanking thin gold lines -->
    <line x1="${cx - lineHalf}" y1="${subY - Math.round(subFont * 0.35)}" x2="${cx + lineHalf}" y2="${subY - Math.round(subFont * 0.35)}" stroke="url(#goldLine)" stroke-width="1.2" opacity="0.45"/>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${subFont}" font-weight="600" letter-spacing="3.5" fill="#e8c98b" filter="url(#luxuryShadow)">${escapeXml(topLabel.toUpperCase())}</text>

    <!-- Main metallic gold title -->
    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${titleFont}" font-weight="700" fill="url(#goldMetallic)" stroke="#4a2b08" stroke-width="1.2" paint-order="stroke" filter="url(#luxuryShadow)">${mainTitle}</text>

    <!-- Delicate ornamental divider with diamond -->
    <line x1="${cx - lineHalf}" y1="${ornamentY}" x2="${cx - 12}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
    <polygon points="${cx},${ornamentY - 5} ${cx + 5},${ornamentY} ${cx},${ornamentY + 5} ${cx - 5},${ornamentY}" fill="#ffe0a2" filter="url(#luxuryShadow)"/>
    <line x1="${cx + 12}" y1="${ornamentY}" x2="${cx + lineHalf}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>

    ${
      senderText
        ? `<text x="${cx}" y="${senderY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="${senderFont}" font-weight="500" fill="#f8f6f2" filter="url(#luxuryShadow)">${senderText}</text>`
        : ""
    }
  </svg>`;

  const finalBuffer = await sharp(rawBg)
    .resize(dims.width, dims.height, { fit: "cover" })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .png()
    .toBuffer();

  return {
    buffer: finalBuffer,
    mimeType: "image/png",
  };
}
