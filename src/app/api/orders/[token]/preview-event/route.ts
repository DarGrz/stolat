import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { chosenTrack, offersSecondVersion } from "@/lib/song-versions";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

/**
 * What the customer does with the clip before paying, for the funnel report (scripts/preview-funnel.ts):
 * "play" (first play), "heard" with the most seconds listened, "pay" (first tap on the pay button).
 * "version" (1 or 2): the customer switched to that version of the song; its variant goes into
 * the film (musicJob.selectedTrackIndex), and the first switch to "Wersja 2" is noted.
 * "publish" (allow true or false): the consent to publish the film, asked under the clip (never for
 * a film with photos; with the concert it was given in the form and stays).
 * Only unpaid orders with a clip; never touches the payment.
 */
/** The clip is 30 s (song-preview PREVIEW_SECONDS). */
const PREVIEW_SECONDS = 30;

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => null)) as { event?: string; seconds?: number; version?: number; allow?: boolean } | null;
  if (!token || token.length < 16 || !body) return new NextResponse(null, { status: 204 });

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order || order.paymentStatus !== "pending" || !order.assets?.audioPreview) return new NextResponse(null, { status: 204 });

  if (body.event === "publish" && typeof body.allow === "boolean") {
    if (order.photo || order.concert) return new NextResponse(null, { status: 204 });
    const saved = await orderStore.setPublicConsentAsync(order, body.allow, FACEBOOK_CONSENT_VERSION)
      .catch((e) => { console.error("[preview-event] consent", e); return false; });
    return NextResponse.json({ saved }, { status: saved ? 200 : 409 });
  }

  const p = { ...order.songPreview };
  const now = new Date().toISOString();
  if (body.event === "play" && !p.playedAt) p.playedAt = now;
  else if (body.event === "heard" && typeof body.seconds === "number" && Number.isFinite(body.seconds)) {
    const seconds = Math.round(Math.min(PREVIEW_SECONDS, Math.max(0, body.seconds)));
    if (seconds <= (p.heardSeconds ?? 0)) return new NextResponse(null, { status: 204 });
    p.heardSeconds = seconds;
    p.playedAt ??= now;
  } else if (body.event === "pay" && !p.payClickedAt) p.payClickedAt = now;
  else if (body.event === "version" && (body.version === 1 || body.version === 2)) {
    const track = offersSecondVersion(order.id) ? chosenTrack(order, body.version) : null;
    if (track === null) return new NextResponse(null, { status: 204 });
    p.chosenVersion = body.version;
    if (body.version === 2) p.altPlayedAt ??= now;
    const job = order.musicJob!;
    const saved = await orderStore.savePreviewAsync({
      ...order,
      songPreview: p,
      musicJob: { ...job, selectedTrackIndex: track, audioUrl: job.tracks![track].audioUrl },
    }).catch((e) => { console.error("[preview-event]", e); return false; });
    // Paid meanwhile: the production already has its song, the choice came too late.
    return NextResponse.json({ saved }, { status: saved ? 200 : 409 });
  } else return new NextResponse(null, { status: 204 });

  await orderStore.savePreviewAsync({ ...order, songPreview: p }).catch((e) => console.error("[preview-event]", e));
  return new NextResponse(null, { status: 204 });
}

