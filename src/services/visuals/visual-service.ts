import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { PRICES } from "@/lib/costs";
import {
  generateImageWithOpenAI,
  getOpenAI,
  inspectGraphicWithOpenAI,
  type Usage,
} from "@/services/openai/openai-service";
import { dedicationInstructions, performerDescription, shortCardWish, type CardDedication } from "@/workflows/production/profiles";
import type { Performance } from "@/types/order";

/**
 * One graphic per order (GPT Image, typography included) → used as the YouTube thumbnail
 * and as the source frame of an 8 s clip (Gemini Omni Flash, image-to-video).
 * Falls back to Gemini image generation / OCR when OPENAI_API_KEY is not configured.
 */

export interface ProviderUsage extends Usage {
  provider: "openai" | "gemini";
}

function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "replace_me") throw new Error("Brak klucza GEMINI_API_KEY.");
  return new GoogleGenAI({ apiKey });
}

async function generateImageWithGemini(prompt: string, aspectRatio: "16:9" | "9:16"): Promise<Buffer> {
  const res = await gemini().models.generateContent({
    model: process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image",
    contents: prompt,
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
  });
  const part = (res.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) {
    throw new Error(`Model obrazów nie zwrócił grafiki (${res.candidates?.[0]?.finishReason ?? "brak odpowiedzi"}).`);
  }
  return Buffer.from(part.inlineData.data, "base64");
}

/** Center-crops to the exact target ratio without distortion, in case a model returns another one. */
async function ensureRatio(image: Buffer, ratio: number): Promise<Buffer> {
  const meta = await sharp(image).metadata();
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (!w || !h || Math.abs(w / h - ratio) < 0.01) return image;
  const targetH = Math.round(w / ratio);
  if (targetH <= h) {
    return sharp(image).extract({ left: 0, top: Math.round((h - targetH) / 2), width: w, height: targetH }).png().toBuffer();
  }
  const targetW = Math.round(h * ratio);
  return sharp(image).extract({ left: Math.round((w - targetW) / 2), top: 0, width: targetW, height: h }).png().toBuffer();
}

export async function generateGraphic(
  prompt: string,
  orientation: "horizontal" | "vertical" = "horizontal"
): Promise<{ image: Buffer; usage: ProviderUsage }> {
  const ratio = orientation === "vertical" ? 9 / 16 : 16 / 9;
  if (getOpenAI()) {
    const { image, usage } = await generateImageWithOpenAI(prompt, orientation);
    return { image: await ensureRatio(image, ratio), usage: { ...usage, provider: "openai" } };
  }
  const image = await generateImageWithGemini(prompt, orientation === "vertical" ? "9:16" : "16:9");
  return {
    image: await ensureRatio(image, ratio),
    usage: { provider: "gemini", model: process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image", inputTokens: 0, outputTokens: 0, usd: PRICES.geminiImageFlat() },
  };
}

async function inspectCard(image: Buffer, instruction: string): Promise<{ text: string; usage: ProviderUsage }> {
  if (getOpenAI()) {
    const { text, usage } = await inspectGraphicWithOpenAI(image, instruction);
    return { text, usage: { ...usage, provider: "openai" } };
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const res = await gemini().models.generateContent({
    model,
    contents: [
      { inlineData: { mimeType: "image/png", data: image.toString("base64") } },
      {
        text: instruction,
      },
    ],
  });
  return { text: res.text ?? "", usage: { provider: "gemini", model, inputTokens: 0, outputTokens: 0, usd: PRICES.geminiTextFlat() } };
}

export async function verifyGraphicText(
  image: Buffer,
  dedication: CardDedication,
  performance?: Performance,
): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  const { text: read, usage } = await inspectCard(image, [
    "Inspect the actual visible card, not the intended design. Compare it to the following lettering specification:",
    dedicationInstructions(dedication),
    "Accept only if every required detail is visible and unobstructed, spelled correctly in Polish (including inflections and digits), and no extra age, sender or words appear.",
    performance
      ? `The visible performers must match this lineup, be elegantly dressed, and remain at the sides without covering any lettering: ${performerDescription(performance)}`
      : "There must be no people.",
    "Reply exactly PASS if all checks pass, otherwise FAIL.",
  ].join(" "));
  const ok = read.trim() === "PASS";
  if (!ok) console.warn("[visuals] Dedication card failed visual verification.");
  return { ok, read, usage };
}

/** On the text-free fallback use labels rather than guessing inflections of Polish names. */
export async function letterFallbackCard(image: Buffer, data: CardDedication): Promise<Buffer> {
  const { width, height } = await sharp(image).metadata();
  if (!width || !height) throw new Error("Nie można ustalić wymiarów kartki.");
  const rows = [
    { text: "Piosenka • Dla kogo?", y: 0.12, size: 0.045 },
    { text: data.recipient, y: 0.21, size: 0.15 },
    ...(data.occasion ? [{ text: data.birthdayAge ? `${data.birthdayAge}. urodziny` : data.occasion, y: 0.42, size: 0.07 }] : []),
    ...(data.sender ? [{ text: /^od\s/i.test(data.sender) ? data.sender : `Od kogo? ${data.sender}`, y: 0.54, size: 0.055 }] : []),
    { text: shortCardWish(data.occasion), y: data.sender ? 0.65 : 0.55, size: 0.05 },
  ];
  const overlays = await Promise.all(rows.map(async ({ text, y, size }) => {
    const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const { data: input, info } = await sharp({ text: {
      text: `<span foreground="#66102a">${escaped}</span>`, rgba: true,
      font: "DejaVu Serif Italic 64", align: "center",
      width: Math.round(width * 0.8), height: Math.round(Math.min(width, height) * size),
    } }).png().toBuffer({ resolveWithObject: true });
    return { input, top: Math.round(height * y), left: Math.floor((width - info.width) / 2) };
  }));
  return sharp(image).composite(overlays).png().toBuffer();
}

/** Animates the graphic into an ~8 s clip (MP4 bytes; any audio track is dropped at render). */
export async function animateGraphic(
  image: Buffer,
  prompt: string,
  seconds = 8
): Promise<{ video: Buffer; jobId: string; model: string; seconds: number; usd: number }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Brak klucza GEMINI_API_KEY.");
  // Veo 3.1 in the Gemini API was shut down on 2026-10-22; Google's replacement for
  // image-to-video is Gemini Omni Flash.
  const model = process.env.VIDEO_MODEL || "gemini-omni-1.2-flash";
  const omni = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
  const interaction = await omni.interactions.create({
    model,
    input: [
      { type: "text", text: prompt },
      { type: "image", data: image.toString("base64"), mime_type: "image/png" },
    ],
  });
  const data = interaction.output_video?.data;
  if (!data) throw new Error("Model wideo nie zwrócił klipu.");
  return {
    video: Buffer.from(data, "base64"),
    jobId: interaction.id ?? "",
    model,
    seconds,
    usd: seconds * PRICES.videoPerSecond(),
  };
}

/** JPEG under YouTube's 2 MB thumbnail limit. */
export async function toThumbnailJpeg(image: Buffer): Promise<Buffer> {
  return sharp(image).resize(1280, 720, { fit: "cover" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}
