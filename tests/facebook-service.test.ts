import { afterEach, describe, expect, it, vi } from "vitest";
import { facebookConfig, FacebookPublishError, publishFacebookReel, publishFacebookVideo } from "@/services/facebook/facebook-service";

const config = { pageId: "123", accessToken: "test-token" };

describe("Facebook publishing API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("stays disabled until explicitly enabled and refuses an incomplete configuration", () => {
    vi.stubEnv("FACEBOOK_PUBLISH_ENABLED", "false");
    expect(facebookConfig()).toBeNull();
    vi.stubEnv("FACEBOOK_PUBLISH_ENABLED", "true");
    vi.stubEnv("FACEBOOK_PAGE_ID", "");
    vi.stubEnv("FACEBOOK_PAGE_ACCESS_TOKEN", "");
    expect(() => facebookConfig()).toThrow("FACEBOOK_PAGE_ID");
  });

  it("uploads the full video using its existing file URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "456" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await publishFacebookVideo(config, { fileUrl: "https://example.com/video", title: "Tytuł", description: "Opis" })).toBe("456");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph-video.facebook.com/v27.0/123/videos");
    expect(JSON.parse(options.body)).toMatchObject({ file_url: "https://example.com/video", title: "Tytuł", description: "Opis" });
  });

  it("saves the reel ID before uploading and publishes with AI disclosure", async () => {
    const saveVideoId = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ video_id: "789" }), { status: 200 }))
      .mockImplementationOnce(async () => {
        expect(saveVideoId).toHaveBeenCalledWith("789");
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      })
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await publishFacebookReel(config, { fileUrl: "https://example.com/reel", description: "Opis" }, saveVideoId)).toBe("789");
    expect(fetchMock.mock.calls[1][0]).toBe("https://rupload.facebook.com/video-upload/v27.0/789");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({
      upload_phase: "finish", video_id: "789", video_state: "PUBLISHED", is_ai_generated: true,
    });
  });

  it("flags an uncertain publication for manual review instead of retrying", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    const error = await publishFacebookVideo(config, { fileUrl: "https://example.com/video", title: "T", description: "D" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FacebookPublishError);
    expect(error).toMatchObject({ needsReview: true });
  });

  it("flags a lost reel publish response for manual review", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ video_id: "789" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockRejectedValueOnce(new Error("network"));
    vi.stubGlobal("fetch", fetchMock);
    const error = await publishFacebookReel(config, { fileUrl: "https://example.com/reel", description: "D" }, async () => {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FacebookPublishError);
    expect(error).toMatchObject({ needsReview: true });
  });
});
