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
  provider: "mock" | "suno" | "kie" | "sunoapi" | "musicapi" | "lyria";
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
        style: clipStyle(input.musicPrompt),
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

/** How long a music provider may take to accept an order (or answer a status check). */
export const MUSIC_SUBMIT_TIMEOUT_MS = 30_000;

/** Kie and sunoapi.org refuse a style over 1000 characters (V4_5), and the song then went to MusicAPI:
 *  cut it at the last full phrase that fits. */
export const MUSIC_STYLE_MAX = 1000;
export function clipStyle(style: string, max = MUSIC_STYLE_MAX): string {
  if (style.length <= max) return style;
  const cut = style.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(", "), cut.lastIndexOf("; "));
  return (end > max * 0.6 ? cut.slice(0, end + 1) : cut).trim();
}

/** Kie's API, also served by sunoapi.org (the same backend and format, its own key and credits). */
const KIE_HOSTS = { kie: "https://api.kie.ai", sunoapi: "https://api.sunoapi.org" } as const;

export class KieMusicProvider implements MusicProviderAdapter {
  readonly name: "kie" | "sunoapi";
  private readonly apiKey: string;
  private readonly base: string;

  constructor(apiKey: string, name: "kie" | "sunoapi" = "kie") {
    this.apiKey = apiKey.trim();
    this.name = name;
    this.base = KIE_HOSTS[name];
  }

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    const label = this.name === "kie" ? "Kie" : "sunoapi.org";
    const response = await fetch(`${this.base}/api/v1/generate`, {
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
      // A provider that hangs instead of answering: give up after 30 s, the next one is tried.
      signal: AbortSignal.timeout(MUSIC_SUBMIT_TIMEOUT_MS),
    });

    const data = (await response.json().catch(() => ({}))) as { code?: number; msg?: string; data?: { taskId?: string } };
    // An error comes as HTTP 200 too (e.g. no credits: code 429 in the body): no task, failed.
    if (!response.ok || !data.data?.taskId) {
      return {
        provider: this.name,
        providerJobId: `${this.name}-err-${input.orderId}`,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "kie-api-v1",
        error: `${label} HTTP ${response.status}${data.code && data.code !== 200 ? ` (${data.code}: ${data.msg ?? ""})` : ""}`,
      };
    }

    return {
      provider: this.name,
      providerJobId: data.data.taskId,
      status: "queued",
      estimatedCostUsd: 0.06,
      licenseVersion: "kie-api-v1",
    };
  }

  async getStatus(providerJobId: string): Promise<MusicJobResult> {
    const response = await fetch(
      `${this.base}/api/v1/generate/record-info?taskId=${encodeURIComponent(providerJobId)}`,
      {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(MUSIC_SUBMIT_TIMEOUT_MS),
      }
    );

    if (!response.ok) {
      return {
        provider: this.name,
        providerJobId,
        status: "failed",
        estimatedCostUsd: 0,
        licenseVersion: "kie-api-v1",
        error: `${this.name === "kie" ? "Kie" : "sunoapi.org"} status HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as {
      data?: {
        status?: string;
        response?: {
          sunoData?: Array<{ id?: string; audioUrl?: string; audio_url?: string; duration?: number }>;
        };
      };
    };
    const rawStatus = data.data?.status;
    const sunoItems = data.data?.response?.sunoData ?? [];

    const tracks: MusicTrackVariant[] = sunoItems
      .filter((item) => Boolean(item.audioUrl || item.audio_url))
      .map((item, idx) => ({
        providerTrackId: item.id || `${providerJobId}-${idx + 1}`,
        audioUrl: (item.audioUrl || item.audio_url) as string,
        durationSeconds: typeof item.duration === "number" ? Math.round(item.duration) : undefined,
        qc: evaluateAudioQuality({
          durationSeconds: typeof item.duration === "number" ? Math.round(item.duration) : undefined,
        }),
      }));

    const recommendedTrackIndex = selectRecommendedTrackIndex(tracks);
    const audioUrl = tracks[recommendedTrackIndex]?.audioUrl;

    return {
      provider: this.name,
      providerJobId,
      // FAILED, CREATE_TASK_FAILED, GENERATE_AUDIO_FAILED, SENSITIVE_WORD_ERROR… end the task.
      status: rawStatus === "SUCCESS" ? "completed" : rawStatus && /FAILED|ERROR/.test(rawStatus) ? "failed" : "processing",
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

/** A comma list cut to `max` characters at a comma (MusicAPI refuses longer negative tags). */
export function clipList(list: string | undefined, max: number): string | undefined {
  const text = list?.trim();
  if (!text || text.length <= max) return text;
  const cut = text.slice(0, max);
  const comma = cut.lastIndexOf(",");
  return (comma > 0 ? cut.slice(0, comma) : cut).trim();
}

/** Kie model ids (AI configuration) → MusicAPI's "mv". */
const MUSICAPI_MODELS: Record<string, string> = {
  V3_5: "sonic-v3-5", V4: "sonic-v4", V4_5: "sonic-v4-5", V4_5PLUS: "sonic-v4-5-plus", V4_5ALL: "sonic-v4-5", V5: "sonic-v5", V5_5: "sonic-v5-5",
};

/**
 * MusicAPI.ai (Suno "sonic" models): the backup for Kie. One task gives two variants
 * (20 credits), polled at /sonic/task/{id}; word timing from /sonic/aligned-lyrics.
 */
export class MusicApiProvider implements MusicProviderAdapter {
  readonly name = "musicapi" as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey.trim();
  }

  private failed(providerJobId: string, error: string): MusicJobResult {
    return { provider: "musicapi", providerJobId, status: "failed", estimatedCostUsd: 0, licenseVersion: "musicapi-sonic-v1", error };
  }

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    const response = await fetch("https://api.musicapi.ai/api/v1/sonic/create", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        custom_mode: true,
        mv: MUSICAPI_MODELS[input.model ?? ""] ?? "sonic-v4-5",
        title: input.title.slice(0, 80),
        prompt: input.lyrics,
        tags: clipStyle(input.musicPrompt),
        negative_tags: clipList(input.excludeStyles, 200) || undefined,
        // Only over https (MusicAPI refuses others, e.g. localhost); polling finds the result anyway.
        webhook_url: APP_CONFIG.siteUrl.startsWith("https://") ? `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/api/webhooks/musicapi` : undefined,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await response.json().catch(() => ({}))) as { task_id?: string; error?: string; type?: string };
    if (!response.ok || !data.task_id) {
      return this.failed(`musicapi-err-${input.orderId}`, `MusicAPI HTTP ${response.status}${data.error ? `: ${data.error}` : ""}`);
    }
    return { provider: "musicapi", providerJobId: data.task_id, status: "queued", estimatedCostUsd: 0.32, licenseVersion: "musicapi-sonic-v1" };
  }

  async getStatus(providerJobId: string): Promise<MusicJobResult> {
    const response = await fetch(`https://api.musicapi.ai/api/v1/sonic/task/${encodeURIComponent(providerJobId)}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(30_000),
    });
    // 202 "not_ready": still making (the clips so far may be in data).
    if (!response.ok && response.status !== 202) return this.failed(providerJobId, `MusicAPI status HTTP ${response.status}`);
    const body = (await response.json()) as {
      data?: Array<{ clip_id?: string; state?: string; audio_url?: string | null; duration?: string | number }>;
    };
    const clips = Array.isArray(body.data) ? body.data : [];
    const tracks: MusicTrackVariant[] = clips
      .filter((c) => c.state === "succeeded" && c.audio_url)
      .map((c, idx) => {
        const seconds = Number(c.duration);
        const durationSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : undefined;
        return {
          providerTrackId: c.clip_id || `${providerJobId}-${idx + 1}`,
          audioUrl: c.audio_url as string,
          durationSeconds,
          qc: evaluateAudioQuality({ durationSeconds }),
        };
      });
    const finished = response.status === 200 && clips.length > 0 && clips.every((c) => c.state === "succeeded" || c.state === "failed");
    if (finished && !tracks.length) return this.failed(providerJobId, "MusicAPI: generowanie muzyki nie powiodło się.");
    const recommendedTrackIndex = selectRecommendedTrackIndex(tracks);
    return {
      provider: "musicapi",
      providerJobId,
      status: finished ? "completed" : "processing",
      audioUrl: tracks[recommendedTrackIndex]?.audioUrl,
      tracks,
      recommendedTrackIndex,
      estimatedCostUsd: 0.32,
      licenseVersion: "musicapi-sonic-v1",
    };
  }

  estimateCost(): number {
    return 0.32;
  }
}

/** Kie, when its key is set; then sunoapi.org and MusicAPI as backups (MUSIC_PROVIDER picks the first). */
export function getMusicProvider(): MusicProviderAdapter {
  // Default to Kie when its key is configured — "mock" must be chosen explicitly.
  const mode = (process.env.MUSIC_PROVIDER
    || (process.env.KIE_API_KEY ? "kie" : process.env.SUNO_ORG_API_KEY ? "sunoapi" : process.env.MUSICAPI_AI_KEY ? "musicapi" : "mock")).toLowerCase();

  if (mode === "suno" && process.env.SUNO_API_BASE_URL && process.env.SUNO_API_KEY) {
    return new SunoProvider(process.env.SUNO_API_BASE_URL, process.env.SUNO_API_KEY);
  }
  if (mode === "kie" && process.env.KIE_API_KEY) return new KieMusicProvider(process.env.KIE_API_KEY);
  if (mode === "sunoapi" && process.env.SUNO_ORG_API_KEY) return new KieMusicProvider(process.env.SUNO_ORG_API_KEY, "sunoapi");
  if (mode === "musicapi" && process.env.MUSICAPI_AI_KEY) return new MusicApiProvider(process.env.MUSICAPI_AI_KEY);
  return new MockMusicProvider();
}

/** The backups to try, in order, when the first provider fails: sunoapi.org, then MusicAPI. */
export function getBackupMusicProviders(primary: MusicProviderAdapter): MusicProviderAdapter[] {
  if (primary.name === "mock") return [];
  const backups: MusicProviderAdapter[] = [];
  if (primary.name !== "sunoapi" && process.env.SUNO_ORG_API_KEY) backups.push(new KieMusicProvider(process.env.SUNO_ORG_API_KEY, "sunoapi"));
  if (primary.name !== "musicapi" && process.env.MUSICAPI_AI_KEY) backups.push(new MusicApiProvider(process.env.MUSICAPI_AI_KEY));
  return backups;
}

/** The provider that made a job (its status must be asked there, whatever is first now). */
export function musicProviderFor(name: MusicJobResult["provider"]): MusicProviderAdapter {
  if (name === "musicapi" && process.env.MUSICAPI_AI_KEY) return new MusicApiProvider(process.env.MUSICAPI_AI_KEY);
  if (name === "sunoapi" && process.env.SUNO_ORG_API_KEY) return new KieMusicProvider(process.env.SUNO_ORG_API_KEY, "sunoapi");
  if (name === "kie" && process.env.KIE_API_KEY) return new KieMusicProvider(process.env.KIE_API_KEY);
  return getMusicProvider();
}

/** Providers that give word timing (karaoke subtitles). */
export type AlignedProvider = "kie" | "sunoapi" | "musicapi";
export const ALIGNED_PROVIDERS: readonly string[] = ["kie", "sunoapi", "musicapi"];

/** Word timing in Kie's shape, from Kie, sunoapi.org or MusicAPI (both pass on Suno's alignment). */
async function fetchAlignment(provider: AlignedProvider, taskId: string, audioId: string): Promise<Array<Partial<TimedWord> & { success?: boolean }>> {
  if (provider === "musicapi") {
    const key = process.env.MUSICAPI_AI_KEY?.trim();
    if (!key) throw new Error("Brak klucza MusicAPI do synchronizacji tekstu.");
    // Their aligner often times out on the first call (504 after ~45 s) and answers the next
    // one: up to three tries, a minute each (only the first call per clip costs a credit).
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch("https://api.musicapi.ai/api/v1/sonic/aligned-lyrics", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ clip_id: audioId }),
          signal: AbortSignal.timeout(60000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { code?: number; data?: { alignment?: Array<{ word?: string; success?: boolean; start_s?: number; end_s?: number }> } };
        if (body.code !== 200 || !Array.isArray(body.data?.alignment)) throw new Error(`MusicAPI status ${body.code}`);
        return body.data.alignment.map((t) => ({ word: t.word, success: t.success, startS: t.start_s, endS: t.end_s }));
      } catch (err) {
        lastError = err;
        if (err instanceof Error && /^HTTP 4/.test(err.message)) break;
      }
    }
    throw lastError;
  }
  const key = (provider === "sunoapi" ? process.env.SUNO_ORG_API_KEY : process.env.KIE_API_KEY)?.trim();
  if (!key) throw new Error(`Brak klucza ${provider} do synchronizacji tekstu.`);
  const res = await fetch(`${KIE_HOSTS[provider]}/api/v1/generate/get-timestamped-lyrics`, {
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
  return body.data.alignedWords;
}

export async function getAlignedWords(taskId: string, audioId: string, provider: AlignedProvider = "kie"): Promise<TimedWord[] | undefined> {
  try {
    const words: TimedWord[] = [];
    for (const token of await fetchAlignment(provider, taskId, audioId)) {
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
