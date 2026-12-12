import { NextRequest, NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { kickFacebookPublication, kickProduction } from "@/workflows/production/pipeline";
import { retryFacebookPublication } from "@/workflows/production/facebook";
import { SOCIAL_KINDS, type SocialKind } from "@/lib/facebook-publication";
import { redoOrderSchema } from "@/lib/validation/admin-order";
import { genderOf, lookupName } from "@/lib/names";
import { hideYouTubeVideo } from "@/services/youtube/youtube-service";
import { unpublishOrder } from "@/workflows/production/unpublish";
import { RECIPIENT_PROFILES } from "@/workflows/production/profiles";
import type { OrderRecord } from "@/types/order";
import { changeOrderEmail, checkNewEmail } from "@/lib/order-email";
import { after } from "next/server";
import { recordAdminEvent, requestInfo } from "@/lib/admin/audit";

export const runtime = "nodejs";

/**
 * Manual resume of one production stage. Everything produced before that stage is kept;
 * the automatic pipeline continues from there. Stages:
 *   lyrics  – new lyrics and music        music   – new music, same lyrics
 *   graphic – new graphic and clip        video   – new clip, same graphic
 *   render  – re-render the final film    youtube – re-publish on YouTube
 *   email   – send the customer e-mail again
 */
const STAGES = ["lyrics", "music", "graphic", "video", "render", "youtube", "youtube_short", "email"] as const;
type Stage = (typeof STAGES)[number];

function resetFor(order: OrderRecord, stage: Stage): NonNullable<OrderRecord["productionState"]> {
  const assets = { ...order.assets };
  // A free song with new lyrics or music waits for the admin's approval again.
  if (order.freeSong && (stage === "lyrics" || stage === "music")) order.freeSong = { ...order.freeSong, approvedAt: undefined };
  switch (stage) {
    case "lyrics":
      order.lyricsResult = undefined;
      order.musicJob = undefined;
      // Pictures chosen from the old lyrics would not match the new song.
      order.lyricImages = undefined;
      delete assets.story16x9;
      delete assets.story9x16;
      order.assets = assets;
      return "paid";
    case "music":
      order.musicJob = undefined;
      delete assets.sourceAudio;
      delete assets.video16x9;
      delete assets.mp3;
      delete assets.audioPreview;
      delete assets.audioPreviewAlt;
      order.assets = assets;
      return "paid";
    case "graphic":
      delete assets.baseImage;
      delete assets.previewCard;
      delete assets.previewCardWithoutPerformers;
      delete assets.card16x9;
      delete assets.textInGraphic;
      delete assets.withoutPerformers16x9;
      delete assets.story16x9;
      delete assets.scenes;
      order.assets = assets;
      return "lyrics_ready";
    case "video":
      delete assets.scenes;
      order.assets = assets;
      return "lyrics_ready";
    case "render":
      delete assets.video16x9;
      order.assets = assets;
      return "audio_review";
    case "youtube":
      order.youtubeResult = undefined;
      order.youtubeShortResult = undefined;
      return "video_review";
    case "youtube_short":
      order.youtubeShortResult = undefined;
      return "video_review";
    case "email":
      order.emailSentAt = undefined;
      return "published";
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ token: string }> }) {
  const adminUser = await getAuthenticatedAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { token } = await context.params;
  const order = await orderStore.findByTokenHashAsync(token);
  if (!order) {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }
  const body = (await req.json().catch(() => ({}))) as { action?: string; stage?: string; kind?: string; linked?: boolean; data?: unknown; email?: unknown };

  // The admin log: which action on which order (the e-mail change with both addresses).
  const auditEvent = {
    kind: "change" as const,
    action: `zamówienie: ${body.action ?? "?"}${body.stage ? ` (${body.stage})` : ""}${body.kind ? ` (${body.kind})` : ""}`,
    adminEmail: adminUser.email ?? null,
    target: order.tokenHash,
    details: body.action === "change_email" ? { from: order.email, to: typeof body.email === "string" ? body.email.trim().slice(0, 160) : null } : body.action === "send_to_payer" ? { to: order.payerEmail ?? null } : null,
    ...requestInfo(req.headers),
  };
  after(() => recordAdminEvent(auditEvent));

  // A wrong address: change it (paid or not); a delivered song goes again to the new one. Logged in the admin log.
  if (body.action === "change_email") {
    const check = await checkNewEmail(body.email);
    if (!check.ok) return NextResponse.json({ error: check.error, suggestion: check.suggestion }, { status: 400 });
    try {
      const result = await changeOrderEmail(order, check.email, adminUser.email ?? "admin");
      return NextResponse.json({ ok: true, order: result.order, resent: result.resent, resendError: result.resendError });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Nie udało się zmienić adresu." }, { status: 500 });
    }
  }

  if (order.paymentStatus !== "paid") {
    return NextResponse.json({ error: "Zamówienie nie jest opłacone." }, { status: 409 });
  }

  // The song also to the payer's address from the payment (once; the order keeps its own address).
  if (body.action === "send_to_payer") {
    if (!order.payerEmail) return NextResponse.json({ error: "Brak adresu płacącego." }, { status: 409 });
    if (!order.emailSentAt) return NextResponse.json({ error: "Piosenka nie jest jeszcze gotowa: wyślemy ją po ukończeniu." }, { status: 409 });
    try {
      const { sendReadyEmailForOrder } = await import("@/workflows/production/pipeline");
      await sendReadyEmailForOrder(order, order.payerEmail);
      return NextResponse.json({ ok: true, order });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Wysyłka nie powiodła się." }, { status: 500 });
    }
  }
  const inProgress = ["lyrics_generating", "audio_generating", "video_rendering", "youtube_uploading", "email_sending"];
  const busy = inProgress.includes(order.productionState ?? "") && Date.now() - new Date(order.updatedAt).getTime() < 5 * 60 * 1000;
  if (body.action === "redo") {
    const parsed = redoOrderSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Nieprawidłowe dane." }, { status: 400 });
    }
    if (busy) return NextResponse.json({ error: "Film właśnie powstaje — spróbuj za kilka minut." }, { status: 409 });
    const warnings = await redo(order, parsed.data);
    await kickProduction(order.id);
    return NextResponse.json({ ok: true, order, warnings });
  }
  if (body.action === "approve_song" || body.action === "song_lyrics") {
    if (!order.freeSong || order.productionState !== "lyrics_ready") {
      return NextResponse.json({ error: "Ta piosenka nie czeka na zatwierdzenie." }, { status: 409 });
    }
    if (body.action === "approve_song") {
      if (order.musicJob?.status !== "completed" || !order.musicJob.audioUrl) {
        return NextResponse.json({ error: "Piosenka jeszcze powstaje — posłuchaj jej przed zatwierdzeniem." }, { status: 409 });
      }
      order.freeSong = { ...order.freeSong, approvedAt: new Date().toISOString() };
    } else {
      // The admin's own corrected lyrics: kept as they are, the music is made again.
      const lyrics = typeof body.data === "string" ? body.data.trim() : "";
      if (lyrics.length < 40 || lyrics.length > 4000) {
        return NextResponse.json({ error: "Tekst musi mieć od 40 do 4000 znaków." }, { status: 400 });
      }
      if (!order.lyricsResult) return NextResponse.json({ error: "Brak tekstu do poprawienia." }, { status: 409 });
      order.lyricsResult = { ...order.lyricsResult, lyrics };
      order.lyricImages = undefined;
      order.musicJob = undefined;
      order.lastError = undefined;
      order.pipelineAttempts = 0;
      order.productionState = "paid";
      order.fulfillmentStatus = "queued";
    }
    order.updatedAt = new Date().toISOString();
    await orderStore.saveAsync(order);
    await kickProduction(order.id);
    return NextResponse.json({ ok: true, order });
  }
  if (body.action === "unpublish") {
    if (order.productionState === "youtube_uploading" && busy) {
      return NextResponse.json({ error: "Film właśnie trafia na YouTube — spróbuj za kilka minut." }, { status: 409 });
    }
    const { removed, errors, keptKinds } = await unpublishOrder(order);
    return NextResponse.json({ ok: errors.length === 0, order, removed, errors, keptKinds }, { status: errors.length ? 502 : 200 });
  }
  if (body.action === "short_related") {
    // Only a note for the admin: the link itself is set by hand in YouTube Studio.
    if (!order.youtubeShortResult?.videoId || typeof body.linked !== "boolean") {
      return NextResponse.json({ error: "To zamówienie nie ma Shorta na YouTube." }, { status: 409 });
    }
    order.youtubeShortResult = { ...order.youtubeShortResult, relatedLinkedAt: body.linked ? new Date().toISOString() : undefined };
    order.updatedAt = new Date().toISOString();
    await orderStore.saveAsync(order);
    return NextResponse.json({ ok: true, relatedLinkedAt: order.youtubeShortResult.relatedLinkedAt ?? null });
  }
  if (body.action === "retry_facebook" && SOCIAL_KINDS.includes(body.kind as SocialKind)) {
    const kind = body.kind as SocialKind;
    try {
      if (!(await retryFacebookPublication(order.id, kind))) {
        return NextResponse.json({ error: "Publikacja wymaga zgody, gotowego pliku i wcześniejszego przesłania na YouTube." }, { status: 409 });
      }
      await kickFacebookPublication(order.id, kind);
      return NextResponse.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się wznowić publikacji Facebook.";
      console.error("[facebook] admin retry failed:", order.id, message);
      return NextResponse.json({ error: message }, { status: 503 });
    }
  }
  if (body.action !== "resume_from" || !STAGES.includes(body.stage as Stage)) {
    return NextResponse.json({ error: "Nieznana akcja lub etap." }, { status: 400 });
  }
  if (body.stage === "youtube_short" && (order.productionState !== "completed"
    || order.youtubeResult?.status !== "uploaded" || !order.youtubeResult.videoId
    || order.youtubeShortResult?.status !== "failed" || !order.assets?.short9x16)) {
    return NextResponse.json({ error: "Można ponowić tylko nieudany Short po przesłaniu pełnego filmu na YouTube." }, { status: 409 });
  }

  if (busy) {
    return NextResponse.json({ error: "Ten etap właśnie trwa — spróbuj za kilka minut." }, { status: 409 });
  }

  const state = resetFor(order, body.stage as Stage);
  order.productionState = state;
  order.fulfillmentStatus = state === "paid" ? "queued" : "generating_assets";
  order.pipelineAttempts = 0;
  order.lastError = undefined;
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);
  await kickProduction(order.id);

  return NextResponse.json({ ok: true, order });
}

/**
 * Corrected data, then the whole film again: new lyrics, music, cards, film and YouTube
 * upload, and an e-mail that apologises and replaces the old link. The old YouTube films are
 * hidden. A redone film is always the customer's version: no ad graphic, no "Subskrybuj".
 */
async function redo(order: OrderRecord, data: import("@/lib/validation/admin-order").RedoOrderInput): Promise<string[]> {
  const warnings: string[] = [];
  for (const old of [order.youtubeResult?.videoId, order.youtubeShortResult?.videoId]) {
    if (!old) continue;
    const hidden = await hideYouTubeVideo(old);
    if (!hidden.ok) warnings.push(`Nie udało się ukryć starego filmu ${old} na YouTube: ${hidden.error}`);
  }
  const known = lookupName(data.recipientName, genderOf(data.recipientType));
  Object.assign(order, {
    occasionType: data.occasionType,
    customOccasion: data.occasionType === "custom" ? data.customOccasion : undefined,
    recipientType: data.recipientType,
    recipientName: known?.nominative ?? data.recipientName,
    nameForms: known ? { genitive: known.genitive, vocative: known.vocative } : undefined,
    senderName: data.senderName,
    age: data.age ?? null,
    hobbies: data.hobbies,
    mood: data.mood,
    email: data.email,
  } satisfies Partial<OrderRecord>);
  // Singers keep their kind; the lead is again the opposite sex of the (maybe corrected) recipient.
  if (order.performance) order.performance = { ...order.performance, lead: RECIPIENT_PROFILES[data.recipientType].vocal };
  order.subscribeButton = false;
  order.lyricsResult = undefined;
  order.musicJob = undefined;
  order.lyricImages = undefined;
  order.cardLines = undefined;
  order.assets = {};
  order.assetsPurgedAt = undefined;
  order.publishHold = undefined;
  // The film is made with the current AI configuration, not the one of the first attempt.
  order.aiConfig = undefined;
  order.youtubeResult = undefined;
  order.youtubeShortResult = undefined;
  order.emailSentAt = undefined;
  order.redo = { at: new Date().toISOString(), count: (order.redo?.count ?? 0) + 1 };
  order.productionState = "paid";
  order.fulfillmentStatus = "queued";
  order.pipelineAttempts = 0;
  order.lastError = undefined;
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);
  return warnings;
}
