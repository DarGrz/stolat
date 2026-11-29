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
  const boxW = Math.round(dims.width * 0.72);
  const boxH = Math.round(dims.height * (dims.height > dims.width ? 0.22 : senderText ? 0.34 : 0.28));
  const boxX = Math.round((dims.width - boxW) / 2);
  const boxY = Math.round(dims.height * (dims.height > dims.width ? 0.16 : 0.14));

  const titleFont = Math.round(Math.min(dims.width, dims.height) * (mainTitle.length > 18 ? 0.088 : 0.105));
  const subFont = Math.round(Math.min(dims.width, dims.height) * 0.036);
  const senderFont = Math.round(Math.min(dims.width, dims.height) * 0.032);

  const titleY = boxY + Math.round(boxH * 0.44);
  const subY = boxY + Math.round(boxH * (senderText ? 0.68 : 0.76));
  const senderY = boxY + Math.round(boxH * 0.88);

  const svg = `<svg width="${dims.width}" height="${dims.height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="goldFill" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff4ce"/>
        <stop offset="50%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#c98e3a"/>
      </linearGradient>
      <filter id="textShadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#040b14" flood-opacity="0.88"/>
      </filter>
    </defs>
    <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="24" fill="#081725" fill-opacity="0.45"/>
    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-size="${titleFont}" font-weight="700" fill="url(#goldFill)" filter="url(#textShadow)">${mainTitle}</text>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-style="italic" font-size="${subFont}" font-weight="600" fill="#ffe0a2" filter="url(#textShadow)">${topLabel}</text>
    ${
      senderText
        ? `<text x="${cx}" y="${senderY}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${senderFont}" font-weight="600" fill="#f8f6f2" filter="url(#textShadow)">${senderText}</text>`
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
