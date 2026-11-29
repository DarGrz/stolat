export interface MusicSubmitInput {
  orderId: string;
  title: string;
  lyrics: string;
  musicPrompt: string;
}

export interface MusicJobResult {
  provider: "mock" | "suno" | "kie" | "lyria";
  providerJobId: string;
  status: "queued" | "processing" | "completed" | "failed";
  audioUrl?: string;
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

export class MockMusicProvider implements MusicProviderAdapter {
  readonly name = "mock" as const;

  async submit(input: MusicSubmitInput): Promise<MusicJobResult> {
    return {
      provider: "mock",
      providerJobId: `mock-music-${input.orderId}`,
      status: "completed",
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

    const data = (await response.json()) as { status?: string; audioUrl?: string };
    const normalized =
      data.status === "completed" || data.status === "SUCCESS"
        ? "completed"
        : data.status === "failed"
          ? "failed"
          : "processing";

    return {
      provider: "suno",
      providerJobId,
      status: normalized,
      audioUrl: data.audioUrl,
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
        model: process.env.KIE_MUSIC_MODEL || "V4",
        title: input.title,
        prompt: input.lyrics,
        style: input.musicPrompt,
        callBackUrl: `${(process.env.NEXT_PUBLIC_SITE_URL || "https://stolatci.pl").replace(/\/$/, "")}/api/webhooks/kie`,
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
      data?: { status?: string; response?: { sunoData?: Array<{ audioUrl?: string }> } };
    };
    const rawStatus = data.data?.status;
    const audioUrl = data.data?.response?.sunoData?.[0]?.audioUrl;

    return {
      provider: "kie",
      providerJobId,
      status: rawStatus === "SUCCESS" ? "completed" : rawStatus === "FAILED" ? "failed" : "processing",
      audioUrl,
      estimatedCostUsd: 0.06,
      licenseVersion: "kie-api-v1",
    };
  }

  estimateCost(): number {
    return 0.06;
  }
}

export function getMusicProvider(): MusicProviderAdapter {
  const mode = (process.env.MUSIC_PROVIDER || "mock").toLowerCase();

  if (mode === "suno" && process.env.SUNO_API_BASE_URL && process.env.SUNO_API_KEY) {
    return new SunoProvider(process.env.SUNO_API_BASE_URL, process.env.SUNO_API_KEY);
  }

  if (mode === "kie" && process.env.KIE_API_KEY) {
    return new KieMusicProvider(process.env.KIE_API_KEY);
  }

  return new MockMusicProvider();
}
