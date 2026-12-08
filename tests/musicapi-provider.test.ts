import { afterEach, describe, expect, it, vi } from "vitest";
import { clipList, getAlignedWords, getBackupMusicProviders, KieMusicProvider, MusicApiProvider, musicProviderFor } from "@/services/music/music-service";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("MusicAPI provider", () => {
  it("sends the lyrics, style and model in custom mode", async () => {
    const fetch = vi.fn().mockResolvedValue(json(200, { message: "success", task_id: "t-1" }));
    vi.stubGlobal("fetch", fetch);
    const job = await new MusicApiProvider("k").submit({ orderId: "o", title: "Sto lat", lyrics: "[Chorus]\nla", musicPrompt: "Polish pop", excludeStyles: "violin", model: "V4_5" });
    expect(job).toMatchObject({ provider: "musicapi", providerJobId: "t-1", status: "queued" });
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toMatchObject({ custom_mode: true, mv: "sonic-v4-5", title: "Sto lat", prompt: "[Chorus]\nla", tags: "Polish pop", negative_tags: "violin" });
  });

  it("cuts the excluded styles to 200 characters at a comma", () => {
    const list = Array.from({ length: 40 }, (_, i) => `style${i}`).join(", ");
    const cut = clipList(list, 200)!;
    expect(cut.length).toBeLessThanOrEqual(200);
    expect(cut.endsWith(",")).toBe(false);
    expect(list.startsWith(cut)).toBe(true);
    expect(clipList("a, b", 200)).toBe("a, b");
  });

  it("reports a refused order as failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(403, { type: "forbidden", error: "insufficient credits" })));
    const job = await new MusicApiProvider("k").submit({ orderId: "o", title: "t", lyrics: "l", musicPrompt: "p" });
    expect(job.status).toBe("failed");
    expect(job.error).toContain("insufficient credits");
  });

  it("is processing while a clip runs and completed with both variants", async () => {
    const clip = (id: string, state: string) => ({ clip_id: id, state, audio_url: state === "succeeded" ? `https://files/${id}.mp3` : null, duration: "150.4" });
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json(202, { type: "not_ready", data: [clip("a", "succeeded"), clip("b", "running")] }))
      .mockResolvedValueOnce(json(200, { code: 200, data: [clip("a", "succeeded"), clip("b", "succeeded")] })));
    const p = new MusicApiProvider("k");
    expect((await p.getStatus("t")).status).toBe("processing");
    const done = await p.getStatus("t");
    expect(done.status).toBe("completed");
    expect(done.tracks?.map((t) => [t.providerTrackId, t.durationSeconds])).toEqual([["a", 150], ["b", 150]]);
    expect(done.audioUrl).toMatch(/^https:\/\/files\//);
  });

  it("fails when every clip failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { code: 200, data: [{ clip_id: "a", state: "failed" }] })));
    expect((await new MusicApiProvider("k").getStatus("t")).status).toBe("failed");
  });

  it("turns MusicAPI word timing into karaoke words", async () => {
    vi.stubEnv("MUSICAPI_AI_KEY", "k");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { code: 200, data: { alignment: [
      { word: "[Chorus]\nSto", success: true, start_s: 0.6, end_s: 0.9 }, { word: " lat", success: true, start_s: 1, end_s: 1.2 },
    ] } })));
    expect(await getAlignedWords("t", "clip", "musicapi")).toEqual([{ word: "\nSto", startS: 0.6, endS: 0.9 }, { word: " lat", startS: 1, endS: 1.2 }]);
  });

  it("backs Kie up with sunoapi.org, then MusicAPI, and checks a job where it was made", () => {
    vi.stubEnv("SUNO_ORG_API_KEY", "");
    vi.stubEnv("MUSICAPI_AI_KEY", "");
    expect(getBackupMusicProviders(new KieMusicProvider("x"))).toEqual([]);
    vi.stubEnv("SUNO_ORG_API_KEY", "s");
    vi.stubEnv("MUSICAPI_AI_KEY", "k");
    vi.stubEnv("KIE_API_KEY", "x");
    expect(getBackupMusicProviders(new KieMusicProvider("x")).map((p) => p.name)).toEqual(["sunoapi", "musicapi"]);
    expect(getBackupMusicProviders(new KieMusicProvider("s", "sunoapi")).map((p) => p.name)).toEqual(["musicapi"]);
    expect(musicProviderFor("musicapi").name).toBe("musicapi");
    expect(musicProviderFor("sunoapi").name).toBe("sunoapi");
    expect(musicProviderFor("kie").name).toBe("kie");
  });
});

describe("sunoapi.org (Kie's API)", () => {
  it("orders at sunoapi.org and reads its snake_case audio links", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json(200, { code: 200, msg: "success", data: { taskId: "t-9" } }))
      .mockResolvedValueOnce(json(200, { code: 200, data: { status: "SUCCESS", response: { sunoData: [{ id: "a", audio_url: "https://f/a.mp3", duration: 150.2 }] } } }));
    vi.stubGlobal("fetch", fetch);
    const p = new KieMusicProvider("s", "sunoapi");
    expect(await p.submit({ orderId: "o", title: "t", lyrics: "l", musicPrompt: "p" })).toMatchObject({ provider: "sunoapi", providerJobId: "t-9", status: "queued" });
    expect(fetch.mock.calls[0][0]).toBe("https://api.sunoapi.org/api/v1/generate");
    const done = await p.getStatus("t-9");
    expect(done).toMatchObject({ provider: "sunoapi", status: "completed", audioUrl: "https://f/a.mp3" });
  });

  it("treats an error in an HTTP 200 answer as a failed order (so the next provider is tried)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { code: 429, msg: "credits insufficient" })));
    const job = await new KieMusicProvider("x").submit({ orderId: "o", title: "t", lyrics: "l", musicPrompt: "p" });
    expect(job.status).toBe("failed");
    expect(job.error).toContain("credits insufficient");
  });

  it("ends a task that failed with any *_FAILED or *_ERROR status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { code: 200, data: { status: "SENSITIVE_WORD_ERROR" } })));
    expect((await new KieMusicProvider("s", "sunoapi").getStatus("t")).status).toBe("failed");
  });
});
