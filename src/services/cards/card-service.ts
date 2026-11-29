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
  const boxW = Math.round(dims.width * (dims.height > dims.width ? 0.84 : 0.68));
  const boxH = Math.round(dims.height * (dims.height > dims.width ? 0.22 : senderText ? 0.38 : 0.32));
  const boxX = Math.round((dims.width - boxW) / 2);
  const boxY = Math.round(dims.height * (dims.height > dims.width ? 0.36 : 0.14));

  const titleFont = Math.round(Math.min(dims.width, dims.height) * (mainTitle.length > 18 ? 0.088 : 0.105));
  const subFont = Math.round(Math.min(dims.width, dims.height) * 0.028);
  const senderFont = Math.round(Math.min(dims.width, dims.height) * 0.03);

  const subY = boxY + Math.round(boxH * 0.24);
  const titleY = boxY + Math.round(boxH * (senderText ? 0.54 : 0.64));
  const ornamentY = boxY + Math.round(boxH * (senderText ? 0.69 : 0.82));
  const senderY = boxY + Math.round(boxH * 0.88);
  const lineHalf = Math.round(boxW * 0.28);

  const svg = `<svg width="${dims.width}" height="${dims.height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="boxFill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#091829" stop-opacity="0.82"/>
        <stop offset="50%" stop-color="#0f2238" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#091829" stop-opacity="0.82"/>
      </linearGradient>
      <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#d8b06a"/>
        <stop offset="25%" stop-color="#fff4ce"/>
        <stop offset="50%" stop-color="#d8b06a"/>
        <stop offset="75%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#b57a29"/>
      </linearGradient>
      <linearGradient id="goldMetallic" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff8e1"/>
        <stop offset="42%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#d8b06a"/>
      </linearGradient>
      <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d8b06a" stop-opacity="0"/>
        <stop offset="50%" stop-color="#fff0c2" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="edgeFlare" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="30%" stop-color="#ffe0a2" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </radialGradient>
      <filter id="luxuryShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#030912" flood-opacity="0.9"/>
      </filter>
    </defs>

    <!-- Frosted navy frame with shiny gold border -->
    <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="26" fill="url(#boxFill)" stroke="url(#goldBorder)" stroke-width="2.5"/>
    <!-- Top & bottom shiny gold edge flares -->
    <ellipse cx="${cx}" cy="${boxY}" rx="${Math.round(boxW * 0.14)}" ry="5" fill="url(#edgeFlare)"/>
    <ellipse cx="${cx}" cy="${boxY + boxH}" rx="${Math.round(boxW * 0.14)}" ry="5" fill="url(#edgeFlare)"/>

    <!-- Occasion label with flanking thin lines -->
    <line x1="${cx - Math.round(boxW * 0.24)}" y1="${subY - Math.round(subFont * 0.35)}" x2="${cx - Math.round(boxW * 0.13)}" y2="${subY - Math.round(subFont * 0.35)}" stroke="#d8b06a" stroke-opacity="0.65" stroke-width="1.2"/>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${subFont}" font-weight="600" letter-spacing="5" fill="#ffe0a2" filter="url(#luxuryShadow)">${escapeXml(topLabel.toUpperCase())}</text>
    <line x1="${cx + Math.round(boxW * 0.13)}" y1="${subY - Math.round(subFont * 0.35)}" x2="${cx + Math.round(boxW * 0.24)}" y2="${subY - Math.round(subFont * 0.35)}" stroke="#d8b06a" stroke-opacity="0.65" stroke-width="1.2"/>

    <!-- Main metallic gold title -->
    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${titleFont}" font-weight="700" fill="url(#goldMetallic)" filter="url(#luxuryShadow)">${mainTitle}</text>

    <!-- Ornamental gold divider with golden fireworks & balloons -->
    <line x1="${cx - lineHalf}" y1="${ornamentY}" x2="${cx - 46}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
    <!-- Left balloon -->
    <ellipse cx="${cx - 28}" cy="${ornamentY - 3}" rx="6" ry="7.5" fill="url(#goldMetallic)" filter="url(#luxuryShadow)"/>
    <path d="M ${cx - 28} ${ornamentY + 5} Q ${cx - 30} ${ornamentY + 11} ${cx - 26} ${ornamentY + 15}" fill="none" stroke="#ffe0a2" stroke-width="1"/>
    <!-- Center golden firework starburst -->
    <g stroke="#ffe0a2" stroke-linecap="round" filter="url(#luxuryShadow)">
      <line x1="${cx}" y1="${ornamentY - 12}" x2="${cx}" y2="${ornamentY + 12}" stroke-width="1.5"/>
      <line x1="${cx - 12}" y1="${ornamentY}" x2="${cx + 12}" y2="${ornamentY}" stroke-width="1.5"/>
      <line x1="${cx - 8}" y1="${ornamentY - 8}" x2="${cx + 8}" y2="${ornamentY + 8}" stroke-width="1.2"/>
      <line x1="${cx + 8}" y1="${ornamentY - 8}" x2="${cx - 8}" y2="${ornamentY + 8}" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${ornamentY}" r="2.5" fill="#fff8e1" stroke="none"/>
      <circle cx="${cx - 14}" cy="${ornamentY - 9}" r="1.4" fill="#ffe0a2" stroke="none"/>
      <circle cx="${cx + 14}" cy="${ornamentY - 9}" r="1.4" fill="#ffe0a2" stroke="none"/>
      <circle cx="${cx - 13}" cy="${ornamentY + 9}" r="1.2" fill="#d8b06a" stroke="none"/>
      <circle cx="${cx + 13}" cy="${ornamentY + 9}" r="1.2" fill="#d8b06a" stroke="none"/>
    </g>
    <!-- Right balloon -->
    <ellipse cx="${cx + 28}" cy="${ornamentY - 3}" rx="6" ry="7.5" fill="url(#goldMetallic)" filter="url(#luxuryShadow)"/>
    <path d="M ${cx + 28} ${ornamentY + 5} Q ${cx + 30} ${ornamentY + 11} ${cx + 26} ${ornamentY + 15}" fill="none" stroke="#ffe0a2" stroke-width="1"/>
    <line x1="${cx + 46}" y1="${ornamentY}" x2="${cx + lineHalf}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>

    ${
      senderText
        ? `<text x="${cx}" y="${senderY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${senderFont}" font-weight="500" fill="#f8f6f2" filter="url(#luxuryShadow)">${senderText}</text>`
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
