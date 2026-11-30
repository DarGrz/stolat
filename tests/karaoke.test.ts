import { afterEach, expect, it, vi } from "vitest";
import { getAlignedWords } from "@/services/music/music-service";
import { buildKaraokeAss } from "../workers/video-renderer/karaoke.mjs";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses the selected recording and leaves instrumental gaps between caption lines", async () => {
  vi.stubEnv("KIE_API_KEY", "test");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ code: 200, data: { alignedWords: [
    { word: "[Chorus]\nKasiu, ", startS: 1.75, endS: 2.44, success: true },
    { word: "śpiewaj!\n", startS: 2.52, endS: 3.14, success: true },
    { word: "Kasiu!", startS: 8, endS: 9, success: true },
  ] } }));
  vi.stubGlobal("fetch", fetcher);
  const words = await getAlignedWords("task", "selected");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ taskId: "task", audioId: "selected" });
  const ass = buildKaraokeAss(words);
  expect(ass).toContain("Dialogue: 0,0:00:01.75,0:00:03.14");
  expect(ass).toContain("{\\kt77\\kf62}śpiewaj!");
  expect(ass).toContain("Dialogue: 0,0:00:08.00,0:00:09.00");
  expect(ass).not.toContain("[Chorus]");
});

it("omits karaoke rather than rendering a partially aligned recording", async () => {
  vi.stubEnv("KIE_API_KEY", "test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: 200, data: { alignedWords: [
    { word: "Kasiu", startS: 1, endS: 2 }, { word: "śpiewaj", success: false },
  ] } })));
  expect(await getAlignedWords("task", "selected")).toBeUndefined();
  expect(console.warn).toHaveBeenCalled();
});
