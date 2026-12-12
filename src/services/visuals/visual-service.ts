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
import { fill, type AiConfig } from "@/lib/ai-config/schema";
import type { Performance } from "@/types/order";
import { ensembleSpec } from "@/lib/ensembles";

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

export async function generateImageWithGemini(cfg: AiConfig, prompt: string, aspectRatio: "16:9" | "9:16"): Promise<Buffer> {
  const res = await gemini().models.generateContent({
    model: cfg.models.geminiImage,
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
export async function ensureRatio(image: Buffer, ratio: number): Promise<Buffer> {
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
  cfg: AiConfig,
  prompt: string,
  orientation: "horizontal" | "vertical" = "horizontal"
): Promise<{ image: Buffer; usage: ProviderUsage }> {
  const ratio = orientation === "vertical" ? 9 / 16 : 16 / 9;
  if (getOpenAI()) {
    const { image, usage } = await generateImageWithOpenAI(cfg, prompt, orientation);
    return { image: await ensureRatio(image, ratio), usage: { ...usage, provider: "openai" } };
  }
  const image = await generateImageWithGemini(cfg, prompt, orientation === "vertical" ? "9:16" : "16:9");
  return {
    image: await ensureRatio(image, ratio),
    usage: { provider: "gemini", model: cfg.models.geminiImage, inputTokens: 0, outputTokens: 0, usd: PRICES.geminiImageFlat() },
  };
}

async function inspectCard(cfg: AiConfig, image: Buffer, instruction: string): Promise<{ text: string; usage: ProviderUsage }> {
  if (getOpenAI()) {
    const { text, usage } = await inspectGraphicWithOpenAI(cfg, image, instruction);
    return { text, usage: { ...usage, provider: "openai" } };
  }
  const model = cfg.models.geminiText;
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

/**
 * Musicians ("Muzycy") are checked loosely: the right kind of band is on the card. Extra
 * dancers or singers, costumes and how an instrument is held are fine (except a fixed head
 * count, like the Three Kings); the anatomy rules of the configured check stay.
 */
function ensembleCheck(configured: string, performance: Performance): string | undefined {
  const ensemble = ensembleSpec(performance);
  if (!ensemble) return undefined;
  const at = configured.indexOf("Fail if");
  return [
    `The card must show ${ensemble.check}`,
    ensemble.count
      ? `Exactly ${ensemble.count} of them must be clearly visible: fail if fewer are shown. What they wear and how each instrument is held or played do not matter.`
      : "How many musicians, dancers or extra singers there are, what they wear and how each instrument is held or played do not matter.",
    "They must never cover any lettering.",
    at >= 0 ? configured.slice(at).trim() : "",
  ].filter(Boolean).join(" ");
}

export async function verifyGraphicText(
  cfg: AiConfig,
  image: Buffer,
  dedication: CardDedication,
  performance?: Performance,
  /** A custom art direction may ask for people on the card. */
  peopleAllowed = false,
): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  const c = cfg.checks.card;
  const { text: read, usage } = await inspectCard(cfg, image, [
    c.intro,
    dedicationInstructions(cfg, dedication),
    c.accept,
    c.spelling,
    c.badge,
    performance
      ? ensembleCheck(c.performers, performance) ?? fill(c.performers, { performers: performerDescription(cfg, performance) })
      : peopleAllowed ? "" : c.noPeople,
    c.reply,
  ].filter(Boolean).join(" "));
  const ok = /^PASS\b/i.test(read.trim()) && !/^FAIL/i.test(read.trim());
  return { ok, read, usage };
}

/**
 * Story scene image. With a reference picture (the name card) OpenAI keeps the same
 * performers; without OpenAI it falls back to a plain Gemini image.
 */
export async function generateSceneImage(
  cfg: AiConfig,
  prompt: string,
  orientation: "horizontal" | "vertical",
  reference?: Buffer,
): Promise<{ image: Buffer; usage: ProviderUsage }> {
  if (reference && getOpenAI()) {
    const ratio = orientation === "vertical" ? 9 / 16 : 16 / 9;
    const { image, usage } = await editImageWithOpenAI(cfg, prompt, reference, orientation);
    return { image: await ensureRatio(image, ratio), usage: { ...usage, provider: "openai" } };
  }
  return generateGraphic(cfg, prompt, orientation);
}

/** Anatomy check for a scene with performers (no lettering to verify there). */
export async function verifySceneAnatomy(cfg: AiConfig, image: Buffer, check: string[] = cfg.checks.anatomy): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  const { text: read, usage } = await inspectCard(cfg, image, check.join(" "));
  const ok = /^PASS\b/i.test(read.trim()) && !/^FAIL/i.test(read.trim());
  return { ok, read, usage };
}

/**
 * Whether an animation kept the card: the original on top, frames of the clip below. Checks
 * the words (video models sometimes write the sung words onto the card) and the look: a model
 * that redraws the card keeps the words but changes the lettering style and the characters.
 */
export async function verifyLetteringKept(cfg: AiConfig, original: Buffer, frames: Buffer[]): Promise<{ ok: boolean; read: string; usage: ProviderUsage }> {
  // Side by side for a portrait card (9:16), stacked for a landscape one.
  const meta = await sharp(original).metadata();
  const portrait = (meta.height ?? 0) > (meta.width ?? 0);
  const [w, h] = portrait ? [324, 576] : [768, 432];
  const pictures = await Promise.all([original, ...frames].map((p) => sharp(p).resize(w, h, { fit: "cover" }).png().toBuffer()));
  const n = pictures.length, gap = 12;
  const sheet = await sharp({ create: { width: portrait ? w * n + gap * (n - 1) : w, height: portrait ? h : h * n + gap * (n - 1), channels: 3, background: "#ffffff" } })
    .composite(pictures.map((input, i) => ({ input, top: portrait ? 0 : i * (h + gap), left: portrait ? i * (w + gap) : 0 })))
    .png().toBuffer();
  const { text: read, usage } = await inspectCard(cfg, sheet, [
    `The ${portrait ? "leftmost" : "top"} picture is the original greeting card. The others are frames from an animation of that card.`,
    "Compare each frame with the original in two ways.",
    "1. Words: all written text (every word of lettering on the card, plates, banners and ribbons) must be exactly the same: nothing added, removed, replaced or garbled.",
    "2. Look: it must be the same picture animated, not a redrawn one. The lettering keeps its typeface, size, colours, 3D/metallic effect and the shape of its plates or banners (e.g. a straight brush-stroke strip must not become a curled paper scroll), in the same place. Every person or character keeps the same face, hair, beard, glasses, clothes and gloves or bare hands. The objects and the background stay the same and in the same place.",
    "Allowed: mouths, eyes, heads, hands and bodies moving (singing, gestures), items held moving with the hands, twinkling lights, floating notes, slight motion of flowers, ribbons and fabric, and small softness from video compression.",
    "Reply PASS if every frame passes both checks.",
    "Otherwise reply FAIL: and what changed (words or look) and in which frame.",
  ].join(" "));
  const ok = /^PASS\b/i.test(read.trim()) && !/^FAIL/i.test(read.trim());
  return { ok, read, usage };
}

/** Animates the graphic into an ~8 s clip (MP4 bytes; any audio track is dropped at render). */
/** With the card as the last frame too: the clip comes back to where it began (the film loops it). */
const LOOP_PROMPT = "The first image is the first frame and the second image is the last frame: they are the same card, so the video starts and ends on exactly this frame, returning smoothly to the starting pose at the end, for a seamless loop. A single continuous shot, no cuts.";

export async function animateGraphic(
  cfg: AiConfig,
  image: Buffer,
  prompt: string,
  seconds = 8,
  /** `loop`: the image is also the last frame (first and last frame interpolation, 3–10 s). */
  opts: { loop?: boolean } = {},
): Promise<{ video: Buffer; jobId: string; model: string; seconds: number; usd: number }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Brak klucza GEMINI_API_KEY.");
  // Veo 3.1 in the Gemini API was shut down on 2026-10-22; Google's replacement for
  // image-to-video is Gemini Omni Flash.
  const model = cfg.models.video;
  const omni = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
  const frame = { type: "image" as const, data: image.toString("base64"), mime_type: "image/png" as const };
  const loop = opts.loop && seconds >= 3 && seconds <= 10;
  const create = (withLoop: boolean) => omni.interactions.create({
    model,
    input: withLoop
      ? [frame, frame, { type: "text", text: `${prompt} ${LOOP_PROMPT}` }]
      : [{ type: "text", text: prompt }, frame],
    // Without a task the model picks one itself and may take the card as a mere reference,
    // redrawing the lettering and the characters; image_to_video keeps it as the first frame
    // (and, with two images, the second as the last: tried on 2026-12-12).
    generation_config: { video_config: { task: "image_to_video" } },
    ...(withLoop ? { response_format: { type: "video", duration: `${seconds}s` } } : {}),
  } as Parameters<typeof omni.interactions.create>[0]);
  // A refused loop request falls back to the plain first-frame animation.
  const interaction = loop
    ? await create(true).catch((err) => { console.warn("[visuals] loop animation refused, plain one instead:", err instanceof Error ? err.message : err); return create(false); })
    : await create(false);
  const data = (interaction as { output_video?: { data?: string } }).output_video?.data;
  if (!data) throw new Error("Model wideo nie zwrócił klipu.");
  return {
    video: Buffer.from(data, "base64"),
    jobId: (interaction as { id?: string }).id ?? "",
    model,
    seconds,
    usd: seconds * PRICES.videoPerSecond(),
  };
}

/** JPEG under YouTube's 2 MB thumbnail limit. */
export async function toThumbnailJpeg(image: Buffer): Promise<Buffer> {
  return sharp(image).resize(1280, 720, { fit: "cover" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}
