import { facebookConfig, publishFacebookPhoto } from "@/services/facebook/facebook-service";
import { resolveInstagramConfig, publishInstagramStoryImage } from "@/services/facebook/instagram-service";
import { publishTikTokPhoto, resolveTikTokConfig } from "@/services/postforme/postforme-service";
import { signedStorageUrl, uploadToStorage } from "@/lib/storage";
import type { NamedayGender } from "@/lib/namedays";
import { generateBackground, holidayMood, seasonMood, warsawWeather, weatherMood } from "./background";
import { getNamedayAdsSettings, runNamedayAds } from "./ads";
import { composeBackground, renderNamedayCard } from "./card";
import { motifPrompt, pickMotifs } from "./motifs";
import {
  LATE_LIMIT_MIN, PREPARE_FROM_HOUR, getNamedayDay, getNamedaySettings, namedayCaption, plannedCards,
  saveNamedayDay, setNamedaySettings, slotMinutes, warsawNow, type NamedayCard, type NamedayDay,
} from "./index";

/**
 * The runner's part of "Dziś imieniny" (it has sharp, the fonts and no time limit):
 * makes the day's cards from 4:00 and publishes each one at its time. Called every minute.
 */

const fileName = (c: Pick<NamedayCard, "slot" | "name">) =>
  `${c.slot.replace(":", "-")}-${c.name.toLocaleLowerCase("pl-PL").normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-")}.png`;

/** Makes the day's backgrounds and cards and saves them (nothing is published here). */
export async function prepareNamedayDay(date: string): Promise<NamedayDay> {
  const dayKey = date.slice(5);
  const planned = plannedCards(date);
  const mood = [seasonMood(dayKey), holidayMood(dayKey, Number(date.slice(0, 4))), weatherMood(await warsawWeather())].filter(Boolean).join(" ");
  const genders = [...new Set(planned.map((c) => c.gender))] as NamedayGender[];
  // A different template for each gender, at random.
  const motifs = pickMotifs(dayKey, genders.length);
  const backgrounds = new Map<NamedayGender, Buffer>();
  await Promise.all(genders.map(async (g, i) => {
    backgrounds.set(g, await composeBackground(await generateBackground(motifPrompt(motifs[i], mood))));
  }));
  const cards: NamedayCard[] = [];
  for (const c of planned) {
    const png = await renderNamedayCard(backgrounds.get(c.gender)!, c.name, c.gender, dayKey);
    const image = await uploadToStorage(`video/nameday/${date}/${fileName(c)}`, png, "image/png");
    cards.push({ ...c, image, state: "ready", motif: motifs[genders.indexOf(c.gender)]?.label });
  }
  const day: NamedayDay = { date, dayKey, mood, preparedAt: new Date().toISOString(), cards };
  await saveNamedayDay(day);
  return day;
}

/** Posts one card: a photo on the Facebook Page, a story on Instagram and a photo post on TikTok (each if switched on). */
async function publishCard(card: NamedayCard, date: string): Promise<Pick<NamedayCard, "facebookPostId" | "instagramId" | "tiktokPostId">> {
  if (!card.image) throw new Error("Brak obrazu karty.");
  const url = await signedStorageUrl(card.image, 3600);
  if (!url) throw new Error("Nie udało się przygotować linku do obrazu.");
  const fb = facebookConfig();
  const ig = await resolveInstagramConfig();
  const errors: string[] = [];
  const tt = await resolveTikTokConfig().catch((e) => { errors.push(`TikTok: ${e instanceof Error ? e.message : e}`); return null; });
  if (!fb && !ig && !tt && !errors.length) throw new Error("Publikacja na Facebooku, Instagramie i TikToku jest wyłączona (FACEBOOK_PUBLISH_ENABLED / INSTAGRAM_PUBLISH_ENABLED / TIKTOK_PUBLISH_ENABLED).");
  const out: Pick<NamedayCard, "facebookPostId" | "instagramId" | "tiktokPostId"> = {};
  if (fb && !card.facebookPostId) {
    try { out.facebookPostId = await publishFacebookPhoto(fb, { imageUrl: url, caption: namedayCaption(card.name, card.gender) }); }
    catch (e) { errors.push(`Facebook: ${e instanceof Error ? e.message : e}`); }
  }
  if (ig && !card.instagramId) {
    try { out.instagramId = await publishInstagramStoryImage(ig, url); }
    catch (e) { errors.push(`Instagram: ${e instanceof Error ? e.message : e}`); }
  }
  if (tt && !card.tiktokPostId) {
    try {
      out.tiktokPostId = await publishTikTokPhoto(tt, {
        imageUrl: url, caption: namedayCaption(card.name, card.gender), title: `Dziś imieniny: ${card.name}`, externalId: `imieniny-${date}-${card.slot}-${card.name}`,
      });
    } catch (e) { errors.push(`TikTok: ${e instanceof Error ? e.message : e}`); }
  }
  if (errors.length) throw Object.assign(new Error(errors.join(" · ")), { partial: out });
  return out;
}

let busy = false;

/** One step: prepare the day if it is time (or the admin asked), then publish what is due. */
export async function runNamedayPosts(now = new Date()): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const settings = await getNamedaySettings();
    const { date, hour, minutes } = warsawNow(now);
    let day = await getNamedayDay(date);

    const adsOn = await getNamedayAdsSettings().then((a) => a.enabled, () => false);
    const asked = Boolean(settings.prepareRequestedAt);
    if (asked || ((settings.enabled || adsOn) && !day && hour >= PREPARE_FROM_HOUR)) {
      if (asked) await setNamedaySettings({ prepareRequestedAt: null });
      // A fresh preparation keeps what already went out today (posts and ads).
      const published = (day?.cards ?? []).filter((c) => c.state === "published" || c.adId);
      try {
        day = await prepareNamedayDay(date);
        if (published.length) {
          day.cards = day.cards.map((c) => published.find((p) => p.slot === c.slot && p.name === c.name) ?? c);
          await saveNamedayDay(day);
        }
        console.log(`[nameday] ${date}: ${day.cards.map((c) => `${c.slot} ${c.name}`).join(", ") || "brak imion"}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[nameday] ${date} prepare failed:`, message);
        await saveNamedayDay({ date, dayKey: date.slice(5), mood: "", preparedAt: new Date().toISOString(), cards: [], error: message.slice(0, 300) });
        return;
      }
    }
    if (settings.enabled && day) await publishDue(day, minutes);

    // Paid ads from the same cards (their own switch); earlier days' ads get paused.
    const earlier = (await Promise.all([1, 2].map((n) => getNamedayDay(shiftDate(date, -n))))).filter((d): d is NamedayDay => Boolean(d));
    await runNamedayAds(day, hour, earlier, saveNamedayDay);
  } finally {
    busy = false;
  }
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Publishes the day's cards whose time has come. */
async function publishDue(day: NamedayDay, minutes: number): Promise<void> {
  for (const card of day.cards) {
    if (card.state !== "ready") continue;
    const late = minutes - slotMinutes(card.slot);
    if (late < 0) continue;
    if (late > LATE_LIMIT_MIN) {
      card.state = "skipped";
      card.error = "Za późno (runner nie działał o tej godzinie).";
      await saveNamedayDay(day);
      continue;
    }
    card.state = "publishing";
    await saveNamedayDay(day);
    try {
      Object.assign(card, await publishCard(card, day.date), { state: "published", publishedAt: new Date().toISOString(), error: undefined });
      console.log(`[nameday] ${card.slot} ${card.name}: opublikowano`);
    } catch (error) {
      const partial = (error as { partial?: Partial<NamedayCard> }).partial ?? {};
      Object.assign(card, partial, {
        state: partial.facebookPostId || partial.instagramId || partial.tiktokPostId ? "published" : "failed",
        publishedAt: new Date().toISOString(),
        error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
      });
      console.error(`[nameday] ${card.slot} ${card.name}:`, card.error);
    }
    await saveNamedayDay(day);
  }
}
