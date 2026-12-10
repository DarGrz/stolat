import { APP_CONFIG } from "@/lib/config";
import { createDailySong } from "@/lib/admin-film";
import {
  getDailySongsDay, getDailySongsSettings, saveDailySongsDay, saveDailySongsSettings, slotDate, slotsToStart,
  takeTopic, warsawNow, type DailySong, type DailySongsDay,
} from "./index";

/**
 * The runner's part of "Piosenki dnia": about two hours before each slot it takes the next topic and
 * starts a song (an order the production pipeline makes and holds until its time). Called every minute.
 */

const songEmail = () => process.env.ADMIN_EMAILS?.split(",").map((e) => e.trim()).find(Boolean) || APP_CONFIG.supportEmail;

let busy = false;

/** Starts the slot's song now (also used by the panel's "Zrób teraz"). */
/** The songs are full-length now: a saved style that still asks for a short song is corrected. */
export function fullLengthStyle(style: string): string {
  const cleaned = style.replace(/,?\s*short song of about[^,.]*/i, "").trim();
  return /full-length song/i.test(cleaned) ? cleaned : `${cleaned.replace(/[.,\s]+$/, "")}, full-length song of about 2 to 2.5 minutes.`;
}

export async function startDailySong(date: string, slot: string, publishAt: Date, day: DailySongsDay, images?: number): Promise<DailySong> {
  let settings = await getDailySongsSettings();
  const taken = takeTopic(settings);
  if (!taken) {
    const song: DailySong = { slot, topicId: "", title: "", description: "", state: "failed", error: "Brak tematów — dopisz je w panelu." };
    day.songs.push(song);
    await saveDailySongsDay(day);
    return song;
  }
  const voice = settings.nextVoice;
  settings = { ...taken.settings, nextVoice: voice === "female" ? "male" : "female" };
  await saveDailySongsSettings(settings);
  const song: DailySong = { slot, topicId: taken.topic.id, title: taken.topic.title, description: taken.topic.description, state: "producing", startedAt: new Date().toISOString() };
  try {
    const order = await createDailySong({
      title: taken.topic.title,
      theme: taken.topic.description || taken.topic.title,
      voice,
      musicStyle: fullLengthStyle(settings.musicStyle),
      daily: { date, slot, publishAt: publishAt.toISOString(), topicId: taken.topic.id, images: images ?? settings.images ?? 1 },
    }, songEmail());
    song.orderId = order.id;
  } catch (error) {
    song.state = "failed";
    song.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
  }
  day.songs.push(song);
  await saveDailySongsDay(day);
  return song;
}

export async function runDailySongs(now = new Date()): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const settings = await getDailySongsSettings();
    if (!settings.enabled) return;
    const { date, minutes } = warsawNow(now);
    const day: DailySongsDay = (await getDailySongsDay(date)) ?? { date, songs: [] };
    const { start, late } = slotsToStart(day, settings.slots, minutes);
    if (late.length) {
      for (const slot of late) day.songs.push({ slot, topicId: "", title: "", description: "", state: "skipped", error: "Za późno (runner nie działał przed tą godziną)." });
      await saveDailySongsDay(day);
    }
    for (const slot of start) {
      const song = await startDailySong(date, slot, slotDate(date, slot), day);
      console.log(`[daily-songs] ${date} ${slot}: ${song.title || "—"} ${song.orderId ?? song.error ?? ""}`);
    }
  } finally {
    busy = false;
  }
}
