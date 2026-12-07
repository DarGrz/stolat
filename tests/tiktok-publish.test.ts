import { afterEach, describe, expect, it, vi } from "vitest";
import { PostForMeError, publishTikTokVideo, resolveTikTokConfig } from "@/services/postforme/postforme-service";
import { consentCovers, eligibleForFacebook, socialCaption } from "@/lib/facebook-publication";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

const config = { apiKey: "key", accountId: "spc_1" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const input = { videoUrl: "https://cdn/short.mp4", caption: "Sto lat", title: "Piosenka dla: Ania", externalId: "o-tiktok" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("publishTikTokVideo", () => {
  it("creates a post for the TikTok account, marked as AI, and waits for its result", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json({ id: "sp_9" }))
      .mockResolvedValueOnce(json({ data: [] }))
      .mockResolvedValueOnce(json({ data: [{ id: "r1", success: true, error: null, platform_data: { url: "https://tiktok.com/@stolatci/video/1" } }] }));
    vi.stubGlobal("fetch", fetch);
    const saved: string[] = [];
    const result = await publishTikTokVideo(config, input, async (id) => { saved.push(id); }, { pollMs: 0 });

    expect(result).toEqual({ postId: "sp_9", url: "https://tiktok.com/@stolatci/video/1", published: true });
    expect(saved).toEqual(["sp_9"]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.postforme.dev/v1/social-posts");
    expect(init.headers.Authorization).toBe("Bearer key");
    expect(JSON.parse(init.body)).toMatchObject({
      caption: "Sto lat", social_accounts: ["spc_1"], media: [{ url: "https://cdn/short.mp4" }], external_id: "o-tiktok",
      platform_configurations: { tiktok: { privacy_status: "public", is_ai_generated: true, title: "Piosenka dla: Ania" } },
    });
    expect(fetch.mock.calls[1][0]).toBe("https://api.postforme.dev/v1/social-post-results?post_id=sp_9");
  });

  it("fails as retryable when TikTok refuses the video", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ id: "sp_9" }))
      .mockResolvedValueOnce(json({ data: [{ id: "r1", success: false, error: "video too short" }] })));
    const error = await publishTikTokVideo(config, input, async () => {}, { pollMs: 0 }).catch((e) => e);
    expect(error).toBeInstanceOf(PostForMeError);
    expect(error.needsReview).toBe(false);
    expect(error.message).toContain("video too short");
  });

  it("returns the accepted post when TikTok has not answered yet", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ id: "sp_9" }))
      .mockResolvedValue(json({ data: [] })));
    const result = await publishTikTokVideo(config, input, async () => {}, { pollMs: 0, maxWaitMs: 0 });
    expect(result).toEqual({ postId: "sp_9", url: null, published: false });
  });

  it("fails as retryable when Post for Me rejects the post", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ message: ["media must be an array"] }, 400)));
    const error = await publishTikTokVideo(config, input, async () => {}).catch((e) => e);
    expect(error).toBeInstanceOf(PostForMeError);
    expect(error.needsReview).toBe(false);
    expect(error.message).toContain("media must be an array");
  });
});

describe("resolveTikTokConfig", () => {
  it("is off without TIKTOK_PUBLISH_ENABLED", async () => {
    vi.stubEnv("TIKTOK_PUBLISH_ENABLED", "");
    expect(await resolveTikTokConfig()).toBeNull();
  });

  it("uses the configured account", async () => {
    vi.stubEnv("TIKTOK_PUBLISH_ENABLED", "true");
    vi.stubEnv("POSTFORME_API_KEY", "key");
    vi.stubEnv("POSTFORME_TIKTOK_ACCOUNT_ID", "spc_7");
    expect(await resolveTikTokConfig()).toEqual({ apiKey: "key", accountId: "spc_7" });
  });

  it("reports a missing TikTok account", async () => {
    vi.stubEnv("TIKTOK_PUBLISH_ENABLED", "true");
    vi.stubEnv("POSTFORME_API_KEY", "key");
    vi.stubEnv("POSTFORME_TIKTOK_ACCOUNT_ID", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ data: [{ id: "spc_x", platform: "bluesky", username: "x", status: "connected" }], meta: { next: null } })));
    await expect(resolveTikTokConfig()).rejects.toThrow("konta TikTok");
  });
});

describe("TikTok consent", () => {
  const order = {
    paymentStatus: "paid" as const, allowPublicDistribution: true, productionState: "published" as const,
    assets: { short9x16: "s.mp4", video16x9: "v.mp4" },
    youtubeResult: { status: "uploaded" as const, videoId: "yt1" },
    youtubeShortResult: { status: "uploaded" as const, videoId: "yt2" },
  };

  it("only orders with the v2 consent go to TikTok; older ones keep Facebook and Instagram", () => {
    const v1 = { ...order, facebookConsentVersion: "facebook-full-video-2026-11-30-v1" };
    const v2 = { ...order, facebookConsentVersion: FACEBOOK_CONSENT_VERSION };
    expect(eligibleForFacebook(v1 as never, "tiktok")).toBe(false);
    expect(eligibleForFacebook(v1 as never, "instagram")).toBe(true);
    expect(eligibleForFacebook(v2 as never, "tiktok")).toBe(true);
    expect(eligibleForFacebook(v2 as never, "reel")).toBe(true);
    expect(consentCovers(undefined, "tiktok")).toBe(false);
  });

  it("the TikTok caption opens with the song's refrain, asks to tag someone and has five plain hashtags", () => {
    const caption = socialCaption("tiktok", "Barbara", "imieniny", "https://stolatci.pl", "Barbaro, hej, hej, sto lat!");
    expect(caption).toBe("Barbaro, hej, hej, sto lat! 🎶\nOznacz kogoś, kto musi to usłyszeć 👇\nPiosenka z imieniem na prezent – link w bio\n\n#imieniny #barbara #stolat #prezent #piosenka");
    expect(caption).not.toContain("https://");
    expect(socialCaption("tiktok", "Dla Bliskiej Osoby", null, "x")).toMatch(/^Dla Bliskiej Osoby, sto lat! 🎶[\s\S]*#życzenia #stolat #prezent #piosenka$/);
  });
});
