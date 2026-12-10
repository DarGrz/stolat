import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { slotMinutes, warsawNow } from "@/lib/nameday-posts";

/**
 * "Piosenki dnia": uplifting songs (one a day now, in the morning) (Suno), each a film of its own — a warm
 * picture with a big heading (the topic) and karaoke, with a gentle movement (no Gemini). The full
 * song goes to YouTube and the Facebook Page, the Short to YouTube Shorts, Facebook/Instagram Reels
 * and TikTok, each pointing to the full song. Topics are written by the admin in the panel and used
 * in turn; when the list runs out it starts again from the top (the panel warns about it).
 * State lives in site_settings: the settings (with the topics) and one entry per day.
 */

/** One song a day, in the morning (Warsaw); the other slots went to name-day films (film-series.ts). */
export const DEFAULT_SLOTS = ["07:30"];
/** A song is started this many minutes before its time (lyrics, music, picture and montage take ~15–30 min). */
export const LEAD_MIN = 120;
/** A slot not started by this many minutes after its time is skipped (the runner was down). */
export const LATE_LIMIT_MIN = 60;

/** A test song (or one the admin held) waits for "Publikuj teraz" until this date. */
export const HELD_UNTIL = "2100-01-01T00:00:00.000Z";

export const DEFAULT_MUSIC_STYLE = "Melodic acoustic pop, warm and cheerful even when the lyrics are touching, acoustic guitar, piano and gentle drums, catchy sing-along chorus, full-length song of about 2 to 2.5 minutes, intimate warm production.";

export interface DailyTopic {
  id: string;
  title: string;
  description: string;
  /** How many songs were made on this topic. */
  used?: number;
}

export interface DailySongsSettings {
  enabled: boolean;
  topics: DailyTopic[];
  slots: string[];
  /** Who sings next: alternates between a woman and a man. */
  nextVoice: "female" | "male";
  musicStyle: string;
  /** Pictures per film (1–4): each from its own stretch of the lyrics. */
  images?: number;
}

export interface DailySong {
  slot: string;
  topicId: string;
  title: string;
  description: string;
  orderId?: string;
  state: "producing" | "skipped" | "failed";
  error?: string;
  startedAt?: string;
}

export interface DailySongsDay {
  date: string;
  songs: DailySong[];
}

export const DEFAULT_TOPICS: Array<[string, string]> = [
  ["Dobrze, że jesteś", "Poczucie własnej wartości i akceptacja."],
  ["Nie jesteś sam", "Bliskość mimo samotności."],
  ["Ktoś o Tobie myśli", "Nadzieja, że jesteśmy dla kogoś ważni."],
  ["Uśmiechnij się dla mnie", "Poprawa humoru i radość z małych rzeczy."],
  ["Zasługujesz na miłość", "Budowanie poczucia własnej wartości."],
  ["Jeszcze wszystko przed Tobą", "Nadzieja na lepszą przyszłość."],
  ["Jesteś piękna taka, jaka jesteś", "Akceptacja własnego wyglądu."],
  ["Ktoś czeka właśnie na Ciebie", "Nadzieja na odnalezienie miłości."],
  ["Dzisiaj będzie dobry dzień", "Pozytywna energia na początek dnia."],
  ["Nie zapomnij o sobie", "Troska o siebie zamiast ciągłego poświęcania się innym."],
  ["Na miłość nigdy nie jest za późno", "Nowe związki i uczucia w dojrzałym wieku."],
  ["Jesteś silniejsza, niż myślisz", "Siła kobiet i pokonywanie trudności."],
  ["Przytulam Cię na odległość", "Wsparcie, tęsknota i bliskość."],
  ["Nie musisz być idealna", "Akceptacja niedoskonałości."],
  ["Chciałbym być teraz obok", "Romantyczna tęsknota za bliską osobą."],
  ["Nie pozwól sobie odebrać uśmiechu", "Odporność na krytykę i negatywne emocje."],
  ["Szczęście jeszcze Cię odnajdzie", "Nadzieja po trudnych doświadczeniach."],
  ["Dla kogoś jesteś całym światem", "Znaczenie naszej obecności w życiu innych."],
  ["Jutro zaczniesz od nowa", "Otucha po nieudanym dniu."],
  ["Życie zaczyna się po czterdziestce", "Radość życia, dojrzałość i nowe możliwości."],
];

export function defaultSettings(): DailySongsSettings {
  return {
    enabled: false,
    topics: DEFAULT_TOPICS.map(([title, description]) => ({ id: randomUUID(), title, description })),
    slots: DEFAULT_SLOTS,
    nextVoice: "female",
    musicStyle: DEFAULT_MUSIC_STYLE,
    images: 3,
  };
}

const SETTINGS_KEY = "daily_songs";
const dayKeyOf = (date: string) => `daily_songs_day:${date}`;

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji bazy danych.");
  return supabase;
}

async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await db().from("site_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`Nie udało się odczytać ustawień: ${error.message}`);
  return ((data as { value?: T } | null)?.value ?? null) as T | null;
}

async function write(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("site_settings").upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać ustawień: ${error.message}`);
}

export async function getDailySongsSettings(): Promise<DailySongsSettings> {
  const saved = await read<Partial<DailySongsSettings>>(SETTINGS_KEY);
  return { ...defaultSettings(), ...(saved ?? {}) };
}

export async function saveDailySongsSettings(settings: DailySongsSettings): Promise<void> {
  await write(SETTINGS_KEY, settings);
}

export const getDailySongsDay = (date: string) => read<DailySongsDay>(dayKeyOf(date));
export const saveDailySongsDay = (day: DailySongsDay) => write(dayKeyOf(day.date), day);

/**
 * The next topic: the least used one, in the list's order — so topics added in the panel go next,
 * and when every topic has had its song the list starts again from the top. Null without topics.
 */
export function takeTopic(settings: DailySongsSettings): { topic: DailyTopic; settings: DailySongsSettings } | null {
  if (!settings.topics.length) return null;
  const least = Math.min(...settings.topics.map((t) => t.used ?? 0));
  const index = settings.topics.findIndex((t) => (t.used ?? 0) === least);
  const topic = { ...settings.topics[index], used: least + 1 };
  return { topic, settings: { ...settings, topics: settings.topics.map((t, i) => (i === index ? topic : t)) } };
}

/** Topics without a song yet (0 = the songs repeat topics: time to add new ones). */
export function unusedTopics(settings: Pick<DailySongsSettings, "topics">): number {
  return settings.topics.filter((t) => !t.used).length;
}

/**
 * The panel's topic list ("Tytuł | opis" per line) as topics; a title already on the list keeps its
 * id and its count, so editing never makes old topics look new.
 */
export function parseTopics(text: string, previous: DailyTopic[]): DailyTopic[] {
  const byTitle = new Map(previous.map((t) => [t.title.toLocaleLowerCase("pl"), t]));
  const out: DailyTopic[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^\s*\d+[.)]?\s+/, "").trim();
    if (!line) continue;
    const [title, ...rest] = line.split(/\s*[|\t]\s*|\s+[–—-]\s+/);
    const clean = title.trim().slice(0, 80);
    if (!clean) continue;
    const old = byTitle.get(clean.toLocaleLowerCase("pl"));
    if (out.some((t) => t.title.toLocaleLowerCase("pl") === clean.toLocaleLowerCase("pl"))) continue;
    out.push({ id: old?.id ?? randomUUID(), title: clean, description: rest.join(" ").trim().slice(0, 300), used: old?.used ?? 0 });
  }
  return out;
}

export const topicsText = (topics: DailyTopic[]) => topics.map((t) => (t.description ? `${t.title} | ${t.description}` : t.title)).join("\n");

/** The moment a slot of a Warsaw day happens, as a Date (handles summer/winter time). */
export function slotDate(date: string, slot: string): Date {
  const guess = new Date(`${date}T${slot}:00Z`);
  // Warsaw is UTC+1 or UTC+2: correct the guess by the offset Warsaw shows at that moment.
  for (const offset of [1, 2]) {
    const candidate = new Date(guess.getTime() - offset * 3600_000);
    const local = warsawNow(candidate);
    if (local.date === date && local.minutes === slotMinutes(slot)) return candidate;
  }
  return new Date(guess.getTime() - 3600_000);
}

/** Slots due to start now: within LEAD_MIN before their time and not yet started or skipped. */
export function slotsToStart(day: DailySongsDay | null, slots: string[], minutes: number): { start: string[]; late: string[] } {
  const done = new Set((day?.songs ?? []).map((s) => s.slot));
  const start: string[] = [];
  const late: string[] = [];
  for (const slot of slots) {
    if (done.has(slot)) continue;
    const at = slotMinutes(slot);
    if (minutes < at - LEAD_MIN) continue;
    if (minutes > at + LATE_LIMIT_MIN) late.push(slot);
    else start.push(slot);
  }
  return { start, late };
}

export { warsawNow, slotMinutes };
