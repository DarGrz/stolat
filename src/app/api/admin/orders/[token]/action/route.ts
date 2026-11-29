import { NextRequest, NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { buildUnifiedFolkPopStyle, generateSongLyrics } from "@/services/lyrics/lyrics-service";
import { getMusicProvider } from "@/services/music/music-service";
import { getYouTubeVideoStatus } from "@/services/youtube/youtube-service";
import { sendSongReadyEmail } from "@/services/email/email-service";

export const runtime = "nodejs";

type AdminAction =
  | "start_production"
  | "approve_audio_and_render"
  | "publish_and_send_email"
  | "retry_video_and_send_email";

async function triggerRemoteRender(params: {
  orderId: string;
  audioUrl?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const workerUrl = process.env.VIDEO_RENDERER_URL;
  if (!workerUrl) {
    return { ok: true };
  }
  if (!params.audioUrl) {
    return { ok: false, error: "Brak audioUrl do renderu wideo (poczekaj na zakończenie Suno/Kie)." };
  }

  const workerSecret = process.env.VIDEO_WORKER_SECRET || process.env.VIDEO_RENDERER_SECRET;
  if (!workerSecret) {
    return { ok: false, error: "Brak VIDEO_WORKER_SECRET — nie można autoryzować workera FFmpeg." };
  }

  try {
    const res = await fetch(`${workerUrl.replace(/\/$/, "")}/render`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${workerSecret}`,
      },
      body: JSON.stringify({
        orderId: params.orderId,
        audioUrl: params.audioUrl,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Worker HTTP ${res.status}: ${text.slice(0, 180)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Błąd połączenia z workerem FFmpeg" };
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const adminUser = await getAuthenticatedAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { token } = await context.params;
  const order = await orderStore.findByTokenHashAsync(token);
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
      await orderStore.saveAsync(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 409 });
    }

    order.productionState = "lyrics_generating";
    order.fulfillmentStatus = "generating_lyrics";
    await orderStore.saveAsync(order);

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
    await orderStore.saveAsync(order);

    return NextResponse.json({ ok: true, order });
  }

  // 2. Kliknięcie 2: Zatwierdź wariant audio i zleć render wideo
  if (action === "approve_audio_and_render") {
    if (!order.musicJob) {
      return NextResponse.json({ error: "Najpierw uruchom produkcję (krok 1)." }, { status: 409 });
    }

    const musicProvider = getMusicProvider();
    if (!order.musicJob.audioUrl && order.musicJob.providerJobId && musicProvider.name !== "mock") {
      const refreshed = await musicProvider.getStatus(order.musicJob.providerJobId);
      if (refreshed.audioUrl) {
        order.musicJob.audioUrl = refreshed.audioUrl;
        order.musicJob.tracks = refreshed.tracks;
        order.musicJob.status = refreshed.status;
      }
    }

    const idx = body.selectedTrackIndex ?? order.musicJob.selectedTrackIndex ?? 0;
    const chosenTrack = order.musicJob.tracks?.[idx];
    order.musicJob.selectedTrackIndex = idx;
    if (chosenTrack?.audioUrl) {
      order.musicJob.audioUrl = chosenTrack.audioUrl;
    }

    order.productionState = "video_rendering";
    order.fulfillmentStatus = "rendering";
    await orderStore.saveAsync(order);

    const renderRes = await triggerRemoteRender({
      orderId: order.id,
      audioUrl: order.musicJob.audioUrl,
    });

    if (!renderRes.ok) {
      order.productionState = "failed";
      order.fulfillmentStatus = "failed";
      order.lastError = renderRes.error;
      order.updatedAt = new Date().toISOString();
      await orderStore.saveAsync(order);
      return NextResponse.json({ error: renderRes.error, order }, { status: 502 });
    }

    order.productionState = "video_review";
    order.lastError = undefined;
    order.updatedAt = new Date().toISOString();
    await orderStore.saveAsync(order);

    return NextResponse.json({ ok: true, order });
  }

  // 3. Kliknięcie 3 lub Ponów całość i wyślij maila
  if (action === "publish_and_send_email" || action === "retry_video_and_send_email") {
    if (!order.allowPublicDistribution) {
      order.productionState = "consent_required";
      order.lastError = "Brak zgody na publiczną publikację na YouTube.";
      await orderStore.saveAsync(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 409 });
    }

    if (action === "retry_video_and_send_email") {
      if (!order.lyricsResult) {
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
      }
      if (!order.musicJob?.audioUrl) {
        const folk = buildUnifiedFolkPopStyle({ seedHex: order.lyricsResult.seed || order.id });
        const musicProvider = getMusicProvider();
        const musicJob = await musicProvider.submit({
          orderId: order.id,
          title: order.lyricsResult.title,
          lyrics: order.lyricsResult.lyrics,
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
      }
      const renderRes = await triggerRemoteRender({
        orderId: order.id,
        audioUrl: order.musicJob.audioUrl,
      });
      if (!renderRes.ok) {
        order.productionState = "failed";
        order.fulfillmentStatus = "failed";
        order.lastError = renderRes.error;
        await orderStore.saveAsync(order);
        return NextResponse.json({ error: renderRes.error, order }, { status: 502 });
      }
    }

    if (order.emailSentAt && action === "publish_and_send_email") {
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
        await orderStore.saveAsync(order);
        return NextResponse.json({ error: order.lastError, order }, { status: 409 });
      }
    }

    order.productionState = "email_sending";
    await orderStore.saveAsync(order);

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
      await orderStore.saveAsync(order);
      return NextResponse.json({ error: order.lastError, order }, { status: 502 });
    }

    order.emailSentAt = new Date().toISOString();
    order.productionState = "completed";
    order.fulfillmentStatus = "completed";
    order.lastError = undefined;
    order.updatedAt = new Date().toISOString();
    await orderStore.saveAsync(order);

    return NextResponse.json({ ok: true, emailMessageId: emailRes.messageId, order });
  }

  return NextResponse.json({ error: "Nieznana akcja." }, { status: 400 });
}
