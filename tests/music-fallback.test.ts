import { afterEach, describe, expect, it, vi } from "vitest";
import { KieMusicProvider, MUSIC_SUBMIT_TIMEOUT_MS } from "@/services/music/music-service";
import { submitMusic } from "@/workflows/production/pipeline";

const request = { orderId: "o", title: "t", lyrics: "l", musicPrompt: "p" };
const ok = (taskId: string) => new Response(JSON.stringify({ code: 200, data: { taskId } }), { status: 200 });

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("music provider fallback", () => {
  it("gives Kie 30 s to accept an order", () => {
    expect(MUSIC_SUBMIT_TIMEOUT_MS).toBe(30_000);
  });

  it("orders from sunoapi.org when Kie hangs past the limit", async () => {
    vi.stubEnv("SUNO_ORG_API_KEY", "s");
    vi.stubEnv("MUSICAPI_AI_KEY", "");
    const fetch = vi.fn((url: string, init?: RequestInit) => url.startsWith("https://api.kie.ai")
      // Kie never answers: only the abort signal ends the call.
      ? new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))
      : Promise.resolve(ok("suno-1")));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException("timed out", "TimeoutError")), ms / 1000); // 30 ms in the test
      return c.signal;
    });
    const job = await submitMusic(new KieMusicProvider("x"), request);
    expect(job).toMatchObject({ provider: "sunoapi", providerJobId: "suno-1" });
    expect(fetch.mock.calls.map((c) => String(c[0]).split("/api/")[0])).toEqual(["https://api.kie.ai", "https://api.sunoapi.org"]);
  });

  it("goes on to MusicAPI when sunoapi.org refuses too, and fails when all do", async () => {
    vi.stubEnv("SUNO_ORG_API_KEY", "s");
    vi.stubEnv("MUSICAPI_AI_KEY", "m");
    vi.stubGlobal("fetch", vi.fn((url: string) => url.includes("musicapi")
      ? Promise.resolve(new Response(JSON.stringify({ task_id: "m-1" }), { status: 200 }))
      : Promise.reject(new TypeError("fetch failed"))));
    expect(await submitMusic(new KieMusicProvider("x"), request)).toMatchObject({ provider: "musicapi", providerJobId: "m-1" });

    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("fetch failed"))));
    await expect(submitMusic(new KieMusicProvider("x"), request)).rejects.toThrow(/fetch failed; fetch failed; fetch failed/);
  });
});
