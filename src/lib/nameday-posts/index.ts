import { APP_CONFIG } from "@/lib/config";
import { namedayPicks, warsawDayKey, type NamedayGender } from "@/lib/namedays";
import { signedStorageUrl } from "@/lib/storage";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * "Dziś imieniny" posts: every morning cards with the day's most popular names go to the
 * Facebook Page (photo post) and Instagram (story). Men at 6:00 and 7:00, women at 8:00 and
 * 9:00. The runner makes the cards from 4:00 (prepare.ts) and publishes each at its time.
 * State lives in site_settings (migration 0016): the switch and one entry per day.
 */

export const SLOTS: Record<NamedayGender, string[]> = { male: ["06:00", "07:00"], female: ["08:00", "09:00"] };
/** The cards are made from this hour on (Warsaw). */
export const PREPARE_FROM_HOUR = 4;
/** A card not out within this many minutes after its time is skipped (the runner was down). */
export const LATE_LIMIT_MIN = 180;

export interface NamedayCard {
  slot: string;
  gender: NamedayGender;
  name: string;
  /** Storage path of the PNG ("video/nameday/…"). */
  image: string | null;
  /** The picture template (motifs.ts), for the panel. */
  motif?: string;
  state: "ready" | "publishing" | "published" | "failed" | "skipped";
  facebookPostId?: string;
  instagramId?: string;
  /** Post for Me post id of the TikTok photo post. */
  tiktokPostId?: string;
  publishedAt?: string;
  error?: string;
  /** Paid ad made from this card (ads.ts), paused after its day. */
  adId?: string;
  adPaused?: boolean;
  /** The campaign goal the ad was made for (ads.ts GOAL); an ad of an earlier goal is made again. */
  adGoal?: string;
  adError?: string;
}

export interface NamedayDay {
  date: string;
  dayKey: string;
  mood: string;
  preparedAt: string;
  cards: NamedayCard[];
  error?: string;
}

export interface NamedaySettings { enabled: boolean; prepareRequestedAt?: string | null }

const SETTINGS_KEY = "nameday_posts";
const dayKeyOf = (date: string) => `nameday_day:${date}`;

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji bazy danych.");
  return supabase;
}

async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await db().from("site_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`Nie udało się odczytać ustawień: ${error.message} — czy migracja 0016_site_settings.sql jest uruchomiona?`);
  return ((data as { value?: T } | null)?.value ?? null) as T | null;
}

async function write(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("site_settings").upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać ustawień: ${error.message}`);
}

export async function getNamedaySettings(): Promise<NamedaySettings> {
  return (await read<NamedaySettings>(SETTINGS_KEY)) ?? { enabled: false };
}

export async function setNamedaySettings(patch: Partial<NamedaySettings>): Promise<void> {
  await write(SETTINGS_KEY, { ...(await getNamedaySettings()), ...patch });
}

export const getNamedayDay = (date: string) => read<NamedayDay>(dayKeyOf(date));
export const saveNamedayDay = (day: NamedayDay) => write(dayKeyOf(day.date), day);

/** Today in Warsaw: "2026-12-04", the hour and minutes since midnight. */
export function warsawNow(now = new Date()): { date: string; minutes: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const hour = Number(get("hour"));
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour, minutes: hour * 60 + Number(get("minute")) };
}

export const slotMinutes = (slot: string) => Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3));

/** The day's cards to make: names and their times. */
export function plannedCards(date: string): Pick<NamedayCard, "slot" | "gender" | "name">[] {
  const picks = namedayPicks(date.slice(5));
  return (["male", "female"] as const).flatMap((g) => picks[g].map((n, i) => ({ slot: SLOTS[g][i], gender: g, name: n.name })));
}

/** Facebook text under the card. */
export function namedayCaption(name: string, gender: NamedayGender): string {
  const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const pron = gender === "male" ? "mu" : "jej";
  const forWhom = gender === "male" ? "niego" : "niej";
  const tag = name.toLocaleLowerCase("pl-PL").normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");
  return [
    `🎉 Dziś imieniny obchodzi ${name}!`,
    `Złóż ${pron} życzenia w wyjątkowy sposób: wyślij muzyczny upominek, piosenkę z teledyskiem dla ${forWhom} 🎵`,
    `Zamów w kilka minut: ${site}/?utm_source=facebook&utm_medium=imieniny&utm_campaign=${encodeURIComponent(tag)}#zamow`,
    "",
    `#imieniny #${tag} #życzenia #prezent #piosenka`,
  ].join("\n");
}

/** For the admin page: the day with a link to each picture. */
export async function namedayDayWithImages(date: string): Promise<(Omit<NamedayDay, "cards"> & { cards: (NamedayCard & { imageUrl: string | null })[] }) | null> {
  const day = await getNamedayDay(date);
  if (!day) return null;
  const cards = await Promise.all(day.cards.map(async (c) => ({ ...c, imageUrl: c.image ? await signedStorageUrl(c.image, 3600) : null })));
  return { ...day, cards };
}

export { warsawDayKey };
