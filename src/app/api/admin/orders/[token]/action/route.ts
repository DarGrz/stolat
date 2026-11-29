import { NextRequest, NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { buildUnifiedFolkPopStyle, generateSongLyrics } from "@/services/lyrics/lyrics-service";
import { getMusicProvider } from "@/services/music/music-service";
import { getYouTubeVideoStatus } from "@/services/youtube/youtube-service";
import { sendSongReadyEmail } from "@/services/email/email-service";

export const runtime = "nodejs";

type AdminAction = "start_production" | "approve_audio_and_render" | "publish_and_send_email";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const order = orderStore.findByTokenHash(token);
  if (!order) {
    return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  }

  let body: { action?: AdminAction; selectedTrackIndex?: number } = {};
  try {
    body = (await req.json()) as { action?: AdminAction; selectedTrackIndex?: number };
  } catch {
    return NextResponse.json({ error: "Nieprawidłowy JSON." }, { status: 400 });
  }

  const action = body.action;
  if (!action) {
    return NextResponse.json({ error: "Brak pola action." }, { status: 400 });
  }

  // 1. Kliknięcie 1: Rozpocznij produkcję (tekst + walidacja + Suno/Kie)
  if (action === "start_production") {
    if (order.paymentStatus !== "paid") {
      return NextResponse.json({ error: "Zamówienie nie jest opłacone." }, { status: 409 });
    }
    if (!order.allowPublicDistribution) {
      order.productionState = "consent_required";
      order.lastError = "Brak wymaganej zgody klienta na publiczną publikację na YouTube.";
      order.updatedAt = new Date().toISOString();
      orderStore.save(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 409 });
    }

    order.productionState = "lyrics_generating";
    order.fulfillmentStatus = "generating_lyrics";
    orderStore.save(order);

    const lyricsResult = await generateSongLyrics({
      occasionType: order.occasionType,
      customOccasion: order.customOccasion,
      recipientName: order.recipientName,
      senderName: order.senderName,
      age: order.age,
      hobbies: order.hobbies,
      musicStyle: "biesiadna",
      mood: order.mood,
    });

    order.lyricsResult = lyricsResult;
    order.productionState = "audio_generating";
    order.fulfillmentStatus = "generating_assets";

    const folk = buildUnifiedFolkPopStyle({ seedHex: lyricsResult.seed });
    const musicProvider = getMusicProvider();
    const musicJob = await musicProvider.submit({
      orderId: order.id,
      title: lyricsResult.title,
      lyrics: lyricsResult.lyrics,
      musicPrompt: folk.style,
      excludeStyles: folk.excludeStyles,
    });

    order.musicJob = {
      provider: musicJob.provider,
      providerJobId: musicJob.providerJobId,
      status: musicJob.status,
      audioUrl: musicJob.audioUrl,
      licenseVersion: musicJob.licenseVersion,
      selectedTrackIndex: musicJob.recommendedTrackIndex ?? 0,
      tracks: musicJob.tracks,
    };
    order.productionState = musicJob.status === "failed" ? "failed" : "audio_review";
    order.lastError = musicJob.error;
    order.updatedAt = new Date().toISOString();
    orderStore.save(order);

    return NextResponse.json({ ok: true, order });
  }

  // 2. Kliknięcie 2: Zatwierdź wariant audio i zleć render wideo
  if (action === "approve_audio_and_render") {
    if (!order.musicJob) {
      return NextResponse.json({ error: "Najpierw uruchom produkcję (krok 1)." }, { status: 409 });
    }

    const idx = body.selectedTrackIndex ?? order.musicJob.selectedTrackIndex ?? 0;
    const chosenTrack = order.musicJob.tracks?.[idx];
    order.musicJob.selectedTrackIndex = idx;
    if (chosenTrack?.audioUrl) {
      order.musicJob.audioUrl = chosenTrack.audioUrl;
    }

    order.productionState = "video_review";
    order.fulfillmentStatus = "rendering";
    order.updatedAt = new Date().toISOString();
    orderStore.save(order);

    return NextResponse.json({ ok: true, order });
  }

  // 3. Kliknięcie 3: Opublikuj publicznie na YouTube i wyślij mail (idempotentnie)
  if (action === "publish_and_send_email") {
    if (!order.allowPublicDistribution) {
      order.productionState = "consent_required";
      order.lastError = "Brak zgody na publiczną publikację na YouTube.";
      orderStore.save(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 409 });
    }

    if (order.emailSentAt) {
      return NextResponse.json({
        ok: true,
        alreadySent: true,
        order,
      });
    }

    if (order.youtubeResult?.videoId) {
      const ytStatus = await getYouTubeVideoStatus(order.youtubeResult.videoId);
      const privacy = ytStatus?.status?.privacyStatus;
      if (privacy && privacy !== "public") {
        order.productionState = "failed";
        order.lastError = `Film YouTube ma status "${privacy}" zamiast "public".`;
        orderStore.save(order);
        return NextResponse.json({ error: order.lastError, order }, { status: 409 });
      }
    }

    order.productionState = "email_sending";
    orderStore.save(order);

    const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
    const orderUrl = `${siteUrl}/zamowienie/${token}`;
    const emailRes = await sendSongReadyEmail({
      to: order.email,
      recipientName: order.recipientName,
      songTitle: order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`,
      orderUrl,
      youtubeUrl: order.youtubeResult?.url,
      occasionLabel:
        order.occasionType === "custom"
          ? order.customOccasion || "Wyjątkowa okazja"
          : order.occasionType === "imieniny"
            ? "Imieniny"
            : "Urodziny",
    });

    if (!emailRes.sent) {
      order.productionState = "email_failed";
      order.lastError = emailRes.error || "Błąd wysyłki e-mail";
      order.updatedAt = new Date().toISOString();
      orderStore.save(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 502 });
    }

    order.emailSentAt = new Date().toISOString();
    order.productionState = "completed";
    order.fulfillmentStatus = "completed";
    order.lastError = undefined;
    order.updatedAt = new Date().toISOString();
    orderStore.save(order);

    return NextResponse.json({ ok: true, emailMessageId: emailRes.messageId, order });
  }

  return NextResponse.json({ error: "Nieznana akcja." }, { status: 400 });
}
