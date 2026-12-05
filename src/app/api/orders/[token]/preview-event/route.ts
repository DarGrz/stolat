import { NextResponse } from "next/server";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";

/**
 * What the customer does with the clip before paying, for the funnel report (scripts/preview-funnel.ts):
 * "play" (first play), "heard" with the most seconds listened, "pay" (first tap on the pay button).
 * Only unpaid orders with a clip; never touches the payment.
 */
/** The clip is 30 s (song-preview PREVIEW_SECONDS). */
const PREVIEW_SECONDS = 30;

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => null)) as { event?: string; seconds?: number } | null;
  if (!token || token.length < 16 || !body) return new NextResponse(null, { status: 204 });

  const order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (!order || order.paymentStatus !== "pending" || !order.assets?.audioPreview) return new NextResponse(null, { status: 204 });

  const p = { ...order.songPreview };
  const now = new Date().toISOString();
  if (body.event === "play" && !p.playedAt) p.playedAt = now;
  else if (body.event === "heard" && typeof body.seconds === "number" && Number.isFinite(body.seconds)) {
    const seconds = Math.round(Math.min(PREVIEW_SECONDS, Math.max(0, body.seconds)));
    if (seconds <= (p.heardSeconds ?? 0)) return new NextResponse(null, { status: 204 });
    p.heardSeconds = seconds;
    p.playedAt ??= now;
  } else if (body.event === "pay" && !p.payClickedAt) p.payClickedAt = now;
  else return new NextResponse(null, { status: 204 });

  await orderStore.savePreviewAsync({ ...order, songPreview: p }).catch((e) => console.error("[preview-event]", e));
  return new NextResponse(null, { status: 204 });
}
