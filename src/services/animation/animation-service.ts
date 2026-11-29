import { GoogleGenAI } from "@google/genai";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

export interface LoopKeyframe {
  imageBytes: string; // base64
  mimeType: "image/png" | "image/jpeg";
}

export interface AnimationRequest {
  orderId: string;
  prompt: string;
  aspectRatio: "16:9";
  durationSeconds?: number;
  loopKeyframe?: LoopKeyframe;
  outputPath?: string;
}

export interface AnimationResult {
  provider: "mock" | "gemini-omni";
  model: string;
  providerJobId: string;
  status: "completed" | "failed";
  outputPath?: string;
  estimatedCostUsd: number;
  error?: string;
}

/**
 * Generates ONE max-length (~10s) 16:9 video clip using Gemini Omni (`gemini-omni-flash-preview`)
 * via the Interactions API (`v1beta`). Falls back to mock when GEMINI_API_KEY is unset.
 */
export async function submitAnimationJob(
  req: AnimationRequest
): Promise<AnimationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.VIDEO_MODEL || "gemini-omni-flash-preview";

  if (!apiKey || apiKey === "replace_me") {
    return {
      provider: "mock",
      model: "mock-loop",
      providerJobId: `mock-omni-${req.orderId}`,
      status: "completed",
      estimatedCostUsd: 0,
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });

    const duration = req.durationSeconds ?? 10;
    const prompt = `${req.prompt} Maximum length ${duration} seconds long. Seamless 16:9 widescreen animation, stable camera, no text, no subtitles, no watermarks.`;

    const input: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: "image/png" | "image/jpeg" }
    > = [{ type: "text", text: prompt }];

    if (req.loopKeyframe) {
      input.push({
        type: "image",
        data: req.loopKeyframe.imageBytes,
        mime_type: req.loopKeyframe.mimeType,
      });
    }

    const interaction = await ai.interactions.create({
      model,
      input,
    });

    const videoData = interaction.output_video?.data;
    if (!videoData) {
      return {
        provider: "gemini-omni",
        model,
        providerJobId: interaction.id || `omni-${req.orderId}`,
        status: "failed",
        estimatedCostUsd: 0,
        error: "Gemini Omni nie zwróciło danych wideo.",
      };
    }

    const outputPath =
      req.outputPath ?? path.join(process.cwd(), "tmp", `${req.orderId}-omni.mp4`);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, Buffer.from(videoData, "base64"));

    return {
      provider: "gemini-omni",
      model,
      providerJobId: interaction.id || `omni-${req.orderId}`,
      status: "completed",
      outputPath,
      estimatedCostUsd: 1.0,
    };
  } catch (error) {
    return {
      provider: "gemini-omni",
      model,
      providerJobId: `omni-err-${req.orderId}`,
      status: "failed",
      estimatedCostUsd: 0,
      error: error instanceof Error ? error.message : "Gemini Omni API error",
    };
  }
}

export const POLISH_ONLY_IMAGE_RULE =
  'ALL visible text, cake toppers, banners, and lettering MUST be strictly in Polish ONLY (e.g. "Sto Lat!"). NEVER write "Happy Birthday" or any English words.';

/**
 * Generates a 16:9 celebratory intro/outro card image via Gemini Image (`gemini-3.1-flash-image`)
 * with strict Polish-only text enforcement.
 */
export async function generateBirthdayCardImage(params: {
  recipientVocative: string;
  subtitle: string;
  sceneDescription: string;
  outputPath: string;
}): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "replace_me") return null;

  const ai = new GoogleGenAI({ apiKey });
  const imageModel = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: `${params.sceneDescription} Centered in clean golden 3D lettering ONLY: "Sto Lat, ${params.recipientVocative}!" and smaller subtitle below: "${params.subtitle}". ${POLISH_ONLY_IMAGE_RULE} No hanging banners, no extra flags.`,
    config: {
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "16:9" },
    },
  });

  const part = (response.candidates?.[0]?.content?.parts ?? []).find(
    (p) => p.inlineData?.data
  );
  if (!part?.inlineData?.data) return null;

  await mkdir(path.dirname(params.outputPath), { recursive: true });
  await writeFile(params.outputPath, Buffer.from(part.inlineData.data, "base64"));
  return params.outputPath;
}

/**
 * Generates up to 5 matching max-length (~10s) scenes in parallel for one music video.
 */
export async function submitMultiSceneAnimationJobs(params: {
  orderId: string;
  scenePrompts: string[];
  outputDir: string;
  durationSeconds?: number;
}): Promise<AnimationResult[]> {
  const prompts = params.scenePrompts.slice(0, 5);
  return Promise.all(
    prompts.map((prompt, idx) =>
      submitAnimationJob({
        orderId: `${params.orderId}-s${idx + 1}`,
        prompt,
        aspectRatio: "16:9",
        durationSeconds: params.durationSeconds ?? 10,
        outputPath: path.join(params.outputDir, `${params.orderId}-s${idx + 1}.mp4`),
      })
    )
  );
}
