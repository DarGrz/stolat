import { orderStore } from "@/lib/orders-store";
import { generateSongLyrics } from "@/services/lyrics/lyrics-service";
import { getMusicProvider } from "@/services/music/music-service";
import type { OrderRecord } from "@/types/order";

export async function runOrderFulfillment(order: OrderRecord): Promise<OrderRecord> {
  // 1. Generate lyrics + prompts (Gemini or Mock)
  order.fulfillmentStatus = "generating_lyrics";
  order.updatedAt = new Date().toISOString();
  orderStore.save(order);

  const lyricsResult = await generateSongLyrics({
    occasionType: order.occasionType,
    customOccasion: order.customOccasion,
    recipientName: order.recipientName,
    senderName: order.senderName,
    age: order.age,
    hobbies: order.hobbies,
    musicStyle: order.musicStyle,
    mood: order.mood,
  });

  order.lyricsResult = lyricsResult;
  order.fulfillmentStatus = "generating_assets";
  order.updatedAt = new Date().toISOString();
  orderStore.save(order);

  // 2. Submit music generation (Suno / Kie / Mock)
  const musicProvider = getMusicProvider();
  const musicJob = await musicProvider.submit({
    orderId: order.id,
    title: lyricsResult.title,
    lyrics: lyricsResult.lyrics,
    musicPrompt: lyricsResult.musicPrompt,
  });

  order.musicJob = {
    provider: musicJob.provider,
    providerJobId: musicJob.providerJobId,
    status: musicJob.status,
    audioUrl: musicJob.audioUrl,
    licenseVersion: musicJob.licenseVersion,
  };

  // 3. YouTube status (upload happens after FFmpeg renders MP4 in worker)
  order.youtubeResult = {
    status: process.env.YOUTUBE_REFRESH_TOKEN ? "uploaded" : "not_configured",
    privacyStatus: order.allowPublicDistribution ? "public" : "unlisted",
  };

  order.fulfillmentStatus =
    musicJob.status === "completed"
      ? "completed"
      : musicJob.status === "failed"
        ? "failed"
        : "generating_assets";
  order.updatedAt = new Date().toISOString();

  return orderStore.save(order);
}
