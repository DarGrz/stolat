import { describe, expect, it } from "vitest";
import { alternateTrack, chosenTrack } from "@/lib/song-versions";
import type { OrderRecord } from "@/types/order";

type Job = NonNullable<OrderRecord["musicJob"]>;
const track = (vocalStartSeconds?: number, ok = true, warnings: string[] = ok ? [] : ["Wykryto długie intro (4.0s > 2.5s)."]) =>
  ({ providerTrackId: "t", audioUrl: "https://x/a.mp3", vocalStartSeconds, qc: { ok, score: 1, warnings } });
const job = (tracks: Job["tracks"], selectedTrackIndex = 0): Job => ({ provider: "kie", providerJobId: "j", status: "completed", licenseVersion: "1", tracks, selectedTrackIndex });

describe("second version of the song", () => {
  it("offers the other variant when it starts singing about as early", () => {
    expect(alternateTrack(job([track(2), track(5)]))).toBe(1);
    expect(alternateTrack(job([track(6), track(1)], 1))).toBe(0);
  });

  it("offers a variant that failed only on the song's length", () => {
    expect(alternateTrack(job([track(2), track(2, false, ["Czas trwania 178s poza zakresem 120–165s."])]))).toBe(1);
  });

  it("skips a variant that starts singing much later, failed the checks or is missing", () => {
    expect(alternateTrack(job([track(2), track(9)]))).toBeNull();
    expect(alternateTrack(job([track(2), track(2, false)]))).toBeNull();
    expect(alternateTrack(job([track(2), track(undefined)]))).toBeNull();
    expect(alternateTrack(job([track(2)]))).toBeNull();
    expect(alternateTrack(undefined)).toBeNull();
  });

  it("maps the customer's choice to the track only when both clips exist", () => {
    const order = { musicJob: job([track(2), track(3)]), songPreview: { versions: [0, 1] as [number, number] }, assets: { audioPreview: "a", audioPreviewAlt: "b" } };
    expect(chosenTrack(order, 1)).toBe(0);
    expect(chosenTrack(order, 2)).toBe(1);
    expect(chosenTrack({ ...order, assets: { audioPreview: "a" } }, 2)).toBeNull();
    expect(chosenTrack({ ...order, musicJob: { ...order.musicJob, status: "processing" } }, 2)).toBeNull();
  });
});
