import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { isInProgressState } from "@/workflows/production/pipeline";
import {
  HELD_UNTIL, getDailySongsDay, getDailySongsSettings, parseTopics, saveDailySongsSettings, warsawNow,
} from "@/lib/daily-songs";
import { startDailySong } from "@/lib/daily-songs/runner";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enabled"), enabled: z.boolean() }),
  z.object({ action: z.literal("topics"), text: z.string().max(50_000) }),
  z.object({ action: z.literal("style"), musicStyle: z.string().trim().min(10).max(1000) }),
  z.object({ action: z.literal("test") }),
  z.object({ action: z.literal("publish"), orderId: z.string().uuid() }),
  z.object({ action: z.literal("hold"), orderId: z.string().uuid() }),
]);

/** "Piosenki dnia": the switch, the topics, the music style, a test song, publishing or holding one song. */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    const d = parsed.data;
    if (d.action === "enabled" || d.action === "topics" || d.action === "style") {
      const settings = await getDailySongsSettings();
      if (d.action === "enabled") settings.enabled = d.enabled;
      if (d.action === "style") settings.musicStyle = d.musicStyle;
      if (d.action === "topics") {
        settings.topics = parseTopics(d.text, settings.topics);
        if (!settings.topics.length) return NextResponse.json({ error: "Lista tematów jest pusta." }, { status: 400 });
      }
      await saveDailySongsSettings(settings);
      return NextResponse.json({ ok: true, topics: settings.topics.length });
    }
    if (d.action === "test") {
      const { date, minutes } = warsawNow();
      const day = (await getDailySongsDay(date)) ?? { date, songs: [] };
      const hhmm = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const song = await startDailySong(date, `próba ${hhmm}`, new Date(HELD_UNTIL), day);
      if (song.state === "failed") return NextResponse.json({ error: song.error }, { status: 500 });
      return NextResponse.json({ ok: true, orderId: song.orderId });
    }
    const order = await orderStore.findByIdAsync(d.orderId);
    const daily = order?.freeSong?.daily;
    if (!order || !daily) return NextResponse.json({ error: "Nie ma takiej piosenki dnia." }, { status: 404 });
    if (order.youtubeResult?.videoId) return NextResponse.json({ error: "Ta piosenka jest już opublikowana." }, { status: 409 });
    // The pipeline saves the whole order after each step: change it only between steps.
    if (isInProgressState(order.productionState ?? "")) return NextResponse.json({ error: "Piosenka jest właśnie w produkcji — spróbuj za minutę." }, { status: 409 });
    order.freeSong = { ...order.freeSong!, daily: { ...daily, publishAt: d.action === "publish" ? new Date().toISOString() : HELD_UNTIL } };
    order.updatedAt = new Date().toISOString();
    await orderStore.saveAsync(order);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd zapisu" }, { status: 500 });
  }
}
