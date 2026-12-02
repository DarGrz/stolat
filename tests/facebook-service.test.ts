import { afterEach, describe, expect, it, vi } from "vitest";
import { facebookConfig, FacebookPublishError, finishFacebookReel, publishFacebookReel, publishFacebookVideo } from "@/services/facebook/facebook-service";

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
    const error = await publishFacebookReel(config, { fileUrl: "https://example.com/reel", description: "D" }, async () => {}, [0]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FacebookPublishError);
    expect(error).toMatchObject({ needsReview: true });
  });

  it("retries the reel publish step after a Facebook 500 while publishing has not started", async () => {
    const status = (phase: string) => new Response(JSON.stringify({ status: { publishing_phase: { status: phase } } }), { status: 200 });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "oops" } }), { status: 500 }))
      .mockResolvedValueOnce(status("not_started"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await finishFacebookReel(config, "789", "D", [0, 0]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe("https://graph.facebook.com/v27.0/789?fields=status");
  });

  it("does not publish again when the reel went through despite the error", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "oops" } }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: { publishing_phase: { status: "complete" } } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await finishFacebookReel(config, "789", "D", [0, 0]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up for review after the retries", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => url.includes("fields=status")
      ? new Response(JSON.stringify({ status: { publishing_phase: { status: "not_started" } } }), { status: 200 })
      : new Response(JSON.stringify({ error: { message: "oops" } }), { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await finishFacebookReel(config, "789", "D", [0, 0]).catch((e: unknown) => e);
    expect(error).toMatchObject({ needsReview: true });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("keeps Facebook's own reason in the error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { message: "An unknown error occurred", code: 1, error_subcode: 99, fbtrace_id: "AbC" },
    }), { status: 500 })));
    const error = await publishFacebookVideo(config, { fileUrl: "https://example.com/v", title: "T", description: "D" }).catch((e: unknown) => e);
    expect((error as Error).message).toBe("Facebook odrzucił żądanie (HTTP 500): An unknown error occurred, kod 1/99 trace AbC.");
  });
});
