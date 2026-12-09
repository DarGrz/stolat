import { createHash } from "node:crypto";
import type { OrderRecord } from "@/types/order";

/**
 * The music provider always makes two variants of a song. Before payment the order page offers
 * both: "Wersja 1" (picked automatically) and, when it is good enough, "Wersja 2". The one the
 * customer listened to last goes into the film.
 */

/** The second version may start singing at most this much later than the first one. */
const ALT_LATER_SECONDS = 5;

/**
 * The checks that matter for a 30 s clip: the song's length (120–165 s) does not, the films are
 * made from longer or shorter songs too; any other warning (a long intro, a missing name) does.
 */
function passesForClip(qc: { ok: boolean; warnings: string[] } | undefined): boolean {
  return !qc || qc.ok || qc.warnings.every((w) => w.startsWith("Czas trwania"));
}

/**
 * The song's other variant to offer as "Wersja 2" (the provider always makes two), or null:
 * only one that passed the checks (except the song's length) and starts singing about as early as the chosen one (the clip
 * is the first 30 s, which must carry the chorus).
 */
export function alternateTrack(job: OrderRecord["musicJob"]): number | null {
  const tracks = job?.tracks ?? [];
  const selected = job?.selectedTrackIndex ?? 0;
  const first = tracks[selected];
  if (!first) return null;
  const i = tracks.findIndex((t, idx) => idx !== selected && Boolean(t.audioUrl) && passesForClip(t.qc));
  if (i < 0) return null;
  const start = tracks[i].vocalStartSeconds;
  const firstStart = first.vocalStartSeconds;
  if (typeof firstStart === "number") {
    if (typeof start !== "number" || start > firstStart + ALT_LATER_SECONDS) return null;
  } else if (typeof start === "number" && start > ALT_LATER_SECONDS * 2) return null;
  return i;
}

/** The track behind "Wersja 1" or "Wersja 2", or null when the order offers no second version. */
export function chosenTrack(order: Pick<OrderRecord, "songPreview" | "musicJob" | "assets">, version: 1 | 2): number | null {
  const versions = order.songPreview?.versions;
  if (!versions || !order.assets?.audioPreviewAlt || order.musicJob?.status !== "completed") return null;
  const track = versions[version - 1];
  return order.musicJob.tracks?.[track]?.audioUrl ? track : null;
}

/**
 * A/B test (from 9.12.2026): half the orders with a second clip are offered "Wersja 2", the other
 * half see one version, so the funnel (scripts/preview-funnel.ts) shows whether it sells more.
 * Fixed by the order id; both halves get the clip made, so they are compared on equal terms.
 */
export function offersSecondVersion(orderId: string): boolean {
  return createHash("sha256").update(`versions:${orderId}`).digest().readUInt32BE(0) % 2 === 0;
}
