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

    const duration = req.durationSeconds ?? Number(process.env.OMNI_CLIP_SECONDS || 5);
    const prompt = `${req.prompt} Maximum length ${duration} seconds long. Seamless 16:9 widescreen animation, central subject composition with generous side margins so 9:16, 4:5, and 1:1 crops never cut off faces or main objects, stable camera, no text, no subtitles, no watermarks.`;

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
  'ALL visible text, cake toppers, banners, and lettering MUST be strictly in Polish ONLY (e.g. "Sto Lat!"). NEVER write "Happy Birthday" or any English words. Do NOT depict children or a spouse around the table unless explicitly requested.';

/**
 * Generates TWO separate celebratory intro/outro card images (16:9 and 9:16)
 * via Gemini Image (`gemini-3.1-flash-image`) with strict Polish-only text.
 */
export async function generateBirthdayCardImages(params: {
  recipientVocative: string;
  subtitle: string;
  senderLabel?: string;
  sceneDescription: string;
  outputDir: string;
  orderId: string;
}): Promise<{ card16x9Path: string | null; card9x16Path: string | null }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "replace_me") {
    return { card16x9Path: null, card9x16Path: null };
  }

  const ai = new GoogleGenAI({ apiKey });
  const imageModel = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
  const senderText = params.senderLabel ? ` Bottom line: "${params.senderLabel}".` : "";
  const basePrompt = `${params.sceneDescription} Centered in clean golden 3D lettering ONLY: "Sto Lat, ${params.recipientVocative}!" and smaller subtitle below: "${params.subtitle}".${senderText} ${POLISH_ONLY_IMAGE_RULE} No hanging banners, no extra flags.`;

  await mkdir(params.outputDir, { recursive: true });

  const generateOne = async (aspectRatio: "16:9" | "9:16", filename: string) => {
    const response = await ai.models.generateContent({
      model: imageModel,
      contents: `${basePrompt} Framed cleanly for ${aspectRatio} aspect ratio.`,
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio },
      },
    });
    const part = (response.candidates?.[0]?.content?.parts ?? []).find(
      (p) => p.inlineData?.data
    );
    if (!part?.inlineData?.data) return null;
    const outPath = path.join(params.outputDir, filename);
    await writeFile(outPath, Buffer.from(part.inlineData.data, "base64"));
    return outPath;
  };

  const [card16x9Path, card9x16Path] = await Promise.all([
    generateOne("16:9", `${params.orderId}-card-16x9.png`),
    generateOne("9:16", `${params.orderId}-card-9x16.png`),
  ]);

  return { card16x9Path, card9x16Path };
}

/**
 * Generates up to 3 matching 5-second scenes in parallel for one music video
 * (configurable via OMNI_SCENES_COUNT / OMNI_CLIP_SECONDS).
 */
export async function submitMultiSceneAnimationJobs(params: {
  orderId: string;
  scenePrompts: string[];
  outputDir: string;
  durationSeconds?: number;
}): Promise<AnimationResult[]> {
  const maxScenes = Number(process.env.OMNI_SCENES_COUNT || 3);
  const prompts = params.scenePrompts.slice(0, maxScenes);
  return Promise.all(
    prompts.map((prompt, idx) =>
      submitAnimationJob({
        orderId: `${params.orderId}-s${idx + 1}`,
        prompt,
        aspectRatio: "16:9",
        durationSeconds:
          params.durationSeconds ?? Number(process.env.OMNI_CLIP_SECONDS || 5),
        outputPath: path.join(params.outputDir, `${params.orderId}-s${idx + 1}.mp4`),
      })
    )
  );
}
