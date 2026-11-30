import { afterEach, describe, expect, it, vi } from "vitest";
import { FacebookPublishError } from "@/services/facebook/facebook-service";
import { instagramConfig, publishInstagramReel } from "@/services/facebook/instagram-service";
import { eligibleForFacebook } from "@/lib/facebook-publication";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

const config = { accountId: "1789", accessToken: "token" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("publishInstagramReel", () => {
  it("creates a Reels container, waits until it is processed and publishes it", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json({ id: "555" }))
      .mockResolvedValueOnce(json({ status_code: "IN_PROGRESS" }))
      .mockResolvedValueOnce(json({ status_code: "FINISHED" }))
      .mockResolvedValueOnce(json({ id: "999" }));
    vi.stubGlobal("fetch", fetch);
    const saved: string[] = [];
    const id = await publishInstagramReel(config, { videoUrl: "https://cdn/short.mp4", caption: "Sto lat" },
      async (c) => { saved.push(c); }, { pollMs: 0 });

    expect(id).toBe("999");
    expect(saved).toEqual(["555"]);
    const [createUrl, createInit] = fetch.mock.calls[0];
    expect(createUrl).toMatch(/\/1789\/media$/);
    expect(JSON.parse(createInit.body)).toMatchObject({ media_type: "REELS", video_url: "https://cdn/short.mp4", share_to_feed: true });
    expect(fetch.mock.calls[3][0]).toMatch(/\/1789\/media_publish$/);
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toEqual({ creation_id: "555" });
  });

  it("fails as retryable when Instagram cannot process the video", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ id: "555" }))
      .mockResolvedValueOnce(json({ status_code: "ERROR" })));
    const error = await publishInstagramReel(config, { videoUrl: "u", caption: "c" }, async () => {}, { pollMs: 0 })
      .catch((e) => e);
    expect(error).toBeInstanceOf(FacebookPublishError);
    expect(error.needsReview).toBe(false);
  });

  it("gives up waiting without publishing", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({ id: "555" }))
      .mockResolvedValue(json({ status_code: "IN_PROGRESS" }));
    vi.stubGlobal("fetch", fetch);
    await expect(publishInstagramReel(config, { videoUrl: "u", caption: "c" }, async () => {}, { pollMs: 0, maxWaitMs: -1 }))
      .rejects.toThrow(/zbyt długo/);
    expect(fetch.mock.calls.some(([url]) => String(url).includes("media_publish"))).toBe(false);
  });

  it("marks a failed publish call for review", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ id: "555" }))
      .mockResolvedValueOnce(json({ status_code: "FINISHED" }))
      .mockResolvedValueOnce(json({ error: { message: "x" } }, 500)));
    const error = await publishInstagramReel(config, { videoUrl: "u", caption: "c" }, async () => {}, { pollMs: 0 })
      .catch((e) => e);
    expect(error.needsReview).toBe(true);
  });
});

describe("instagramConfig", () => {
  it("is off by default and falls back to the Facebook Page token", () => {
    expect(instagramConfig()).toBeNull();
    vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "true");
    vi.stubEnv("INSTAGRAM_ACCOUNT_ID", "1789");
    vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", "");
    vi.stubEnv("FACEBOOK_PAGE_ACCESS_TOKEN", "page-token");
    expect(instagramConfig()).toEqual({ accountId: "1789", accessToken: "page-token" });
  });
});

describe("eligibleForFacebook(instagram)", () => {
  const base = {
    paymentStatus: "paid" as const, allowPublicDistribution: true, facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
    productionState: "published" as const, assets: { short9x16: "short.mp4" },
    youtubeResult: { status: "uploaded" as const, videoId: "full" },
  };
  it("needs the uploaded YouTube Short", () => {
    expect(eligibleForFacebook({ ...base, youtubeShortResult: { status: "uploaded", videoId: "s" } }, "instagram")).toBe(true);
    expect(eligibleForFacebook({ ...base, youtubeShortResult: { status: "failed" } }, "instagram")).toBe(false);
  });
});

describe("visibleSocialPublications", () => {
  const items = [{ kind: "video" }, { kind: "reel" }, { kind: "instagram" }];
  it("hides Instagram entries while Instagram is switched off", async () => {
    const { visibleSocialPublications } = await import("@/services/facebook/instagram-service");
    expect(visibleSocialPublications(items).map((i) => i.kind)).toEqual(["video", "reel"]);
    vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "true");
    expect(visibleSocialPublications(items)).toHaveLength(3);
  });
});
