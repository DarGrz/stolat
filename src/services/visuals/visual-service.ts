import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { PRICES } from "@/lib/costs";
import {
  editImageWithOpenAI,
  generateImageWithOpenAI,
  getOpenAI,
  inspectGraphicWithOpenAI,
  type Usage,
} from "@/services/openai/openai-service";
import { dedicationInstructions, performerDescription, type CardDedication } from "@/workflows/production/profiles";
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
  /** A custom art direction may ask for people on the card. */
  peopleAllowed = false,
): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  const { text: read, usage } = await inspectCard(image, [
    "Inspect the actual visible card, not the intended design. Compare it to the following lettering specification:",
    dedicationInstructions(dedication),
    "Accept only if every required detail is visible and unobstructed, spelled correctly in Polish (including inflections and digits), and no extra age, sender or words appear.",
    "The occasion after \"z okazji\" must be lowercase unless it is a proper name (\"z okazji imienin\", not \"z okazji Imienin\"). Compare every word letter by letter with the specification, including Polish diacritics, and fail on any missing, extra or different letter in a name or word (for example \"Grzesieka\" or \"Grzesika\" instead of \"Grześka\"); a decorative cursive letter whose shape matches (such as ł drawn with a flourish) counts as correct. Do not fail for other capitalisation, line breaks, flourishes, or whether the signature comes before or after the wish.",
    "The dedication panel or badge and all of its lettering must lie entirely above the bottom fifth of the image (karaoke subtitles go there); fail if any part of the badge or lettering reaches into the bottom fifth.",
    performance
      ? `The visible performers must match this lineup, be elegantly dressed and never cover any lettering; they may stand beside, above or behind the dedication badge: ${performerDescription(performance)} Fail if any person has an extra or missing arm or hand, a detached hand, or more than one microphone, or if a body ends unnaturally in mid-air with background visible directly below it.`
      : peopleAllowed ? "" : "There must be no people.",
    "Reply with exactly PASS if all checks pass. Otherwise reply FAIL: followed by the failed rules, one short reason each.",
  ].filter(Boolean).join(" "));
  const ok = /^PASS\b/i.test(read.trim()) && !/^FAIL/i.test(read.trim());
  return { ok, read, usage };
}

/**
 * Story scene image. With a reference picture (the name card) OpenAI keeps the same
 * performers; without OpenAI it falls back to a plain Gemini image.
 */
export async function generateSceneImage(
  prompt: string,
  orientation: "horizontal" | "vertical",
  reference?: Buffer,
): Promise<{ image: Buffer; usage: ProviderUsage }> {
  if (reference && getOpenAI()) {
    const ratio = orientation === "vertical" ? 9 / 16 : 16 / 9;
    const { image, usage } = await editImageWithOpenAI(prompt, reference, orientation);
    return { image: await ensureRatio(image, ratio), usage: { ...usage, provider: "openai" } };
  }
  return generateGraphic(prompt, orientation);
}

/** Anatomy check for a scene with performers (no lettering to verify there). */
export async function verifySceneAnatomy(image: Buffer): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  const { text: read, usage } = await inspectCard(image, [
    "Inspect this picture of performers.",
    "Fail if any person has an extra or missing arm or hand, a detached hand, distorted fingers or face, or holds more than one microphone, if a body ends unnaturally in mid-air with background visible directly below it, or if any text or lettering is visible.",
    "Reply with exactly PASS if everything looks natural. Otherwise reply FAIL: followed by a short reason.",
  ].join(" "));
  const ok = /^PASS\b/i.test(read.trim()) && !/^FAIL/i.test(read.trim());
  return { ok, read, usage };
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
