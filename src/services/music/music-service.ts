import { APP_CONFIG } from "@/lib/config";
import type { TimedWord } from "@/types/order";
export interface MusicSubmitInput {
  orderId: string;
  title: string;
  lyrics: string;
  musicPrompt: string;
  excludeStyles?: string;
  /** Music model from the AI configuration. */
  model?: string;
}

export interface AudioQcReport {
  ok: boolean;
  score: number;
  durationSeconds?: number;
  durationInRange: boolean;
  vocalStartSeconds?: number;
  longIntroDetected: boolean;
  warnings: string[];
}

export interface MusicTrackVariant {
  alignedWords?: TimedWord[];
  providerTrackId: string;
  audioUrl: string;
  durationSeconds?: number;
  vocalStartSeconds?: number;
  qc: AudioQcReport;
}

export interface MusicJobResult {
  provider: "mock" | "suno" | "kie" | "lyria";
  providerJobId: string;
  status: "queued" | "processing" | "completed" | "failed";
  audioUrl?: string;
  tracks?: MusicTrackVariant[];
  recommendedTrackIndex?: number;
  estimatedCostUsd: number;
  licenseVersion: string;
  error?: string;
}

export interface MusicProviderAdapter {
  readonly name: MusicJobResult["provider"];
  submit(input: MusicSubmitInput): Promise<MusicJobResult>;
  getStatus(providerJobId: string): Promise<MusicJobResult>;
  estimateCost(): number;
}

export function evaluateAudioQuality(params: {
  durationSeconds?: number;
  vocalStartSeconds?: number;
  transcriptFirstLine?: string;
  recipientName?: string;
}): AudioQcReport {
  const warnings: string[] = [];
  let score = 100;

  const durationInRange =
    typeof params.durationSeconds === "number"
      ? params.durationSeconds >= 120 && params.durationSeconds <= 165
      : true;

  if (typeof params.durationSeconds === "number" && !durationInRange) {
    warnings.push(`Czas trwania ${params.durationSeconds}s poza zakresem 120–165s.`);
    score -= 25;
  }

  const longIntroDetected =
    typeof params.vocalStartSeconds === "number" && params.vocalStartSeconds > 2.5;

  if (longIntroDetected) {
    warnings.push(`Wykryto długie intro (${params.vocalStartSeconds?.toFixed(1)}s > 2.5s).`);
    score -= 40;
  }

  if (params.transcriptFirstLine && params.recipientName) {
    const line = params.transcriptFirstLine.toLowerCase();
    const stem = params.recipientName.trim().toLowerCase().slice(0, 3);
    if (!line.includes("sto lat") && !line.includes(stem)) {
      warnings.push("Początek transkrypcji nie potwierdza frazy 'Sto lat' / imienia.");
      score -= 20;
    }
  }

  return {
    ok: !longIntroDetected && durationInRange && warnings.length === 0,
    score: Math.max(0, score),
    durationSeconds: params.durationSeconds,
    durationInRange,
    vocalStartSeconds: params.vocalStartSeconds,
    longIntroDetected,
    warnings,
  };
}

function selectRecommendedTrackIndex(tracks: MusicTrackVariant[]): number {
  if (tracks.length <= 1) return 0;
  let bestIdx = 0;
  for (let i = 1; i < tracks.length; i++) {
    if (tracks[i].qc.score > tracks[bestIdx].qc.score) {
      bestIdx = i;
    }
  }
  return bestIdx;
}

export class MockMusicProvider implements MusicProviderAdapter {
  readonly name = "mock" as const;

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    return {
      provider: "mock",
      providerJobId: `mock-music-${input.orderId}`,
      status: "completed",
      tracks: [
        {
          providerTrackId: `mock-track-${input.orderId}-1`,
          audioUrl: "",
          durationSeconds: 145,
          qc: evaluateAudioQuality({ durationSeconds: 145, vocalStartSeconds: 1.0 }),
        },
      ],
      recommendedTrackIndex: 0,
      estimatedCostUsd: 0,
      licenseVersion: "mock-local-only",
    };
  }

  async getStatus(providerJobId: string): Promise<MusicJobResult> {
    return {
      provider: "mock",
      providerJobId,
      status: "completed",
      estimatedCostUsd: 0,
      licenseVersion: "mock-local-only",
    };
  }

  estimateCost(): number {
    return 0;
  }
}

export class SunoProvider implements MusicProviderAdapter {
  readonly name = "suno" as const;
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
  }

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    const response = await fetch(`${this.baseUrl}/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        title: input.title,
        prompt: input.lyrics,
        style: input.musicPrompt,
        excludeStyles: input.excludeStyles,
        customMode: true,
        instrumental: false,
      }),
    });

    if (!response.ok) {
      return {
        provider: "suno",
        providerJobId: `suno-err-${input.orderId}`,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "suno-unverified",
        error: `Suno HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as { jobId?: string; id?: string; data?: { taskId?: string } };
    const jobId = data.jobId || data.id || data.data?.taskId || `suno-${input.orderId}`;

    return {
      provider: "suno",
      providerJobId: jobId,
      status: "queued",
      estimatedCostUsd: 0.08,
      licenseVersion: "suno-commercial-pending-verification",
    };
  }

  async getStatus(providerJobId: string): Promise<MusicJobResult> {
    const response = await fetch(`${this.baseUrl}/status/${encodeURIComponent(providerJobId)}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });

    if (!response.ok) {
      return {
        provider: "suno",
        providerJobId,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "suno-commercial-pending-verification",
        error: `Suno status HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as {
      status?: string;
      audioUrl?: string;
      duration?: number;
    };
    const normalized =
      data.status === "completed" || data.status === "SUCCESS"
        ? "completed"
        : data.status === "failed"
          ? "failed"
          : "processing";

    const tracks: MusicTrackVariant[] = data.audioUrl
      ? [
          {
            providerTrackId: `${providerJobId}-1`,
            audioUrl: data.audioUrl,
            durationSeconds: data.duration,
            qc: evaluateAudioQuality({ durationSeconds: data.duration }),
          },
        ]
      : [];

    return {
      provider: "suno",
      providerJobId,
      status: normalized,
      audioUrl: data.audioUrl,
      tracks,
      recommendedTrackIndex: 0,
      estimatedCostUsd: 0.08,
      licenseVersion: "suno-commercial-pending-verification",
    };
  }

  estimateCost(): number {
    return 0.08;
  }
}

export class KieMusicProvider implements MusicProviderAdapter {
  readonly name = "kie" as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    const response = await fetch("https://api.kie.ai/api/v1/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        customMode: true,
        instrumental: false,
        model: input.model || "V4_5",
        title: input.title,
        prompt: input.lyrics,
        style: input.musicPrompt,
        negativeTags: input.excludeStyles,
        callBackUrl: `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/api/webhooks/kie`,
      }),
    });

    if (!response.ok) {
      return {
        provider: "kie",
        providerJobId: `kie-err-${input.orderId}`,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "kie-api-v1",
        error: `Kie HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as { data?: { taskId?: string } };
    return {
      provider: "kie",
      providerJobId: data.data?.taskId || `kie-${input.orderId}`,
      status: "queued",
      estimatedCostUsd: 0.06,
      licenseVersion: "kie-api-v1",
    };
  }

  async getStatus(providerJobId: string): Promise<MusicJobResult> {
    const response = await fetch(
      `https://api.kie.ai/api/v1/generate/record-info?taskId=${encodeURIComponent(providerJobId)}`,
      {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      }
    );

    if (!response.ok) {
      return {
        provider: "kie",
        providerJobId,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "kie-api-v1",
        error: `Kie status HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as {
      data?: {
        status?: string;
        response?: {
          sunoData?: Array<{ id?: string; audioUrl?: string; duration?: number }>;
        };
      };
    };
    const rawStatus = data.data?.status;
    const sunoItems = data.data?.response?.sunoData ?? [];

    const tracks: MusicTrackVariant[] = sunoItems
      .filter((item) => Boolean(item.audioUrl))
      .map((item, idx) => ({
        providerTrackId: item.id || `${providerJobId}-${idx + 1}`,
        audioUrl: item.audioUrl as string,
        durationSeconds: typeof item.duration === "number" ? Math.round(item.duration) : undefined,
        qc: evaluateAudioQuality({
          durationSeconds: typeof item.duration === "number" ? Math.round(item.duration) : undefined,
        }),
      }));

    const recommendedTrackIndex = selectRecommendedTrackIndex(tracks);
    const audioUrl = tracks[recommendedTrackIndex]?.audioUrl;

    return {
      provider: "kie",
      providerJobId,
      status: rawStatus === "SUCCESS" ? "completed" : rawStatus === "FAILED" ? "failed" : "processing",
      audioUrl,
      tracks,
      recommendedTrackIndex,
      estimatedCostUsd: 0.06,
      licenseVersion: "kie-api-v1",
    };
  }

  estimateCost(): number {
    return 0.06;
  }
}

export function getMusicProvider(): MusicProviderAdapter {
  // Default to Kie when its key is configured — "mock" must be chosen explicitly.
  const mode = (process.env.MUSIC_PROVIDER || (process.env.KIE_API_KEY ? "kie" : "mock")).toLowerCase();

  if (mode === "suno" && process.env.SUNO_API_BASE_URL && process.env.SUNO_API_KEY) {
    return new SunoProvider(process.env.SUNO_API_BASE_URL, process.env.SUNO_API_KEY);
  }

  if (mode === "kie" && process.env.KIE_API_KEY) {
    return new KieMusicProvider(process.env.KIE_API_KEY);
  }

  return new MockMusicProvider();
}

export async function getAlignedWords(taskId: string, audioId: string): Promise<TimedWord[] | undefined> {
  const key = process.env.KIE_API_KEY;
  if (!key) throw new Error("Brak klucza Kie do synchronizacji tekstu.");
  try {
    const res = await fetch("https://api.kie.ai/api/v1/generate/get-timestamped-lyrics", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ taskId, audioId }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as {
      code?: number;
      data?: { alignedWords?: Array<Partial<TimedWord> & { success?: boolean }> };
    };
    if (body.code !== 200 || !Array.isArray(body.data?.alignedWords)) throw new Error(`Kie status ${body.code}`);
    const words: TimedWord[] = [];
    for (const token of body.data.alignedWords) {
      if (typeof token?.word !== "string") throw new Error("Niepełny tekst synchronizacji.");
      const word = token.word.replace(/\[[^\]]*\]/g, "");
      if (!/[\p{L}\p{N}]/u.test(word)) continue;
      const { startS, endS } = token;
      if (token.success === false || typeof startS !== "number" || typeof endS !== "number" ||
          !Number.isFinite(startS) || !Number.isFinite(endS) || startS < (words.at(-1)?.startS ?? 0) || endS < startS) {
        throw new Error("Niepełna synchronizacja słów.");
      }
      words.push({ word, startS, endS });
    }
    if (!words.length) throw new Error("Brak zsynchronizowanych słów.");
    return words;
  } catch (error) {
    console.warn(`[music] Karaoke unavailable for track ${audioId}; rendering without subtitles.`, error);
    return undefined;
  }
}
