import { APP_CONFIG } from "@/lib/config";
import { downloadFromStorage } from "@/lib/storage";
import { GRAPH } from "@/services/facebook/facebook-service";
import type { NamedayGender } from "@/lib/namedays";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { NamedayCard, NamedayDay } from "./index";
import { META_PIXEL_ID } from "@/lib/meta-pixel";

/**
 * Paid "Dziś imieniny" ads: one campaign of our own ("StoLatCi.pl – Imieniny", traffic to the
 * site, stories and reels only, because the cards are 9:16) with a daily budget. Every day at
 * 6:00 the day's cards become its ads; yesterday's are paused, so nothing spends between midnight
 * and 6:00. The ad account is shared with other businesses: only this campaign is ever touched.
 */

export const ADS_START_HOUR = 6;
export const ADS_DEFAULT_BUDGET_PLN = 20;
export const ADS_MIN_BUDGET_PLN = 5;
export const ADS_MAX_BUDGET_PLN = 200;
const CAMPAIGN_NAME = "StoLatCi.pl – Imieniny (automat)";
const SETTINGS_KEY = "nameday_ads";
/** Meta refuses new ad posts from an app in development mode; the app must be switched to Live. */
const DEV_MODE_SUBCODE = 1885183;
const DEV_MODE_MESSAGE = "Aplikacja Meta „StoLatCi.pl” jest w trybie deweloperskim, a Meta tworzy reklamy tylko z aplikacji w trybie Live: developers.facebook.com → Moje aplikacje → StoLatCi.pl → przełącznik „Tryb aplikacji: Live”. Po przełączeniu reklamy ruszą same (próba co 15 minut).";

export interface NamedayAdsSettings {
  enabled: boolean;
  /** Daily budget in zł. */
  budget: number;
  campaignId?: string;
  adsetId?: string;
  /** What the campaign on Meta was last set to, so a change in the panel is applied once. */
  applied?: { enabled: boolean; budget: number };
  error?: string | null;
  errorAt?: string | null;
}

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji bazy danych.");
  return supabase;
}

export async function getNamedayAdsSettings(): Promise<NamedayAdsSettings> {
  const { data, error } = await db().from("site_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
  if (error) throw new Error(`Nie udało się odczytać ustawień reklam: ${error.message}`);
  return { enabled: false, budget: ADS_DEFAULT_BUDGET_PLN, ...((data as { value?: NamedayAdsSettings } | null)?.value ?? {}) };
}

export async function setNamedayAdsSettings(patch: Partial<NamedayAdsSettings>): Promise<void> {
  const value = { ...(await getNamedayAdsSettings()), ...patch };
  const { error } = await db().from("site_settings").upsert({ key: SETTINGS_KEY, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać ustawień reklam: ${error.message}`);
}

interface AdsConfig { account: string; token: string; pageId: string; instagramId?: string }

function adsConfig(): AdsConfig {
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  const pageId = process.env.FACEBOOK_PAGE_ID?.trim();
  if (!token || !pageId) throw new Error("Brak FACEBOOK_PAGE_ACCESS_TOKEN / FACEBOOK_PAGE_ID.");
  const account = (process.env.META_AD_ACCOUNT_ID?.trim() || "act_462183431570213").replace(/^(\d)/, "act_$1");
  return { account, token, pageId, instagramId: process.env.INSTAGRAM_ACCOUNT_ID?.trim() || undefined };
}

async function graph(cfg: AdsConfig, path: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const init: RequestInit = body
    ? { method: "POST", body: new URLSearchParams({ ...Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])), access_token: cfg.token }) }
    : {};
  const url = body ? `${GRAPH}/${path}` : `${GRAPH}/${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(cfg.token)}`;
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string; error_user_msg?: string; error_subcode?: number } };
  if (json.error?.error_subcode === DEV_MODE_SUBCODE) throw new Error(DEV_MODE_MESSAGE);
  if (!res.ok || json.error) throw new Error(`Meta Ads: ${json.error?.error_user_msg || json.error?.message || `HTTP ${res.status}`}`.slice(0, 300));
  return json;
}

/** DSA (EU) "who benefits / who pays": copied from the existing StoLatCi.pl ad set. */
async function dsaNames(cfg: AdsConfig): Promise<{ dsa_beneficiary: string; dsa_payor: string }> {
  const fallback = { dsa_beneficiary: "StoLatCi.pl", dsa_payor: "StoLatCi.pl" };
  try {
    const res = await graph(cfg, `${cfg.account}/adsets?fields=dsa_beneficiary,dsa_payor,campaign{name}&limit=100`);
    const own = (res.data as { dsa_beneficiary?: string; dsa_payor?: string; campaign?: { name?: string } }[] | undefined)
      ?.find((a) => /stolatci/i.test(a.campaign?.name ?? "") && a.dsa_beneficiary && a.dsa_payor);
    return own ? { dsa_beneficiary: own.dsa_beneficiary!, dsa_payor: own.dsa_payor! } : fallback;
  } catch {
    return fallback;
  }
}

/** The Instagram account linked to the page, when INSTAGRAM_ACCOUNT_ID is not set. */
let linkedInstagramId: string | undefined;
async function linkedInstagram(cfg: AdsConfig): Promise<string | undefined> {
  if (linkedInstagramId) return linkedInstagramId;
  try {
    const page = await graph(cfg, `${cfg.pageId}?fields=instagram_business_account`);
    linkedInstagramId = (page.instagram_business_account as { id?: string } | undefined)?.id || undefined;
  } catch {
    // no Instagram: the ad set falls back to the Facebook feed
  }
  return linkedInstagramId;
}

/** Our campaign and ad set, created the first time (paused until applySettings switches them on). */
async function ensureCampaign(cfg: AdsConfig, s: NamedayAdsSettings): Promise<{ campaignId: string; adsetId: string }> {
  if (s.campaignId && s.adsetId) return { campaignId: s.campaignId, adsetId: s.adsetId };
  let campaignId = s.campaignId;
  if (!campaignId) {
    const campaign = await graph(cfg, `${cfg.account}/campaigns`, {
      name: CAMPAIGN_NAME,
      objective: "OUTCOME_TRAFFIC",
      status: "PAUSED",
      special_ad_categories: [],
      daily_budget: String(Math.round(s.budget * 100)),
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    });
    campaignId = String(campaign.id);
    // Saved at once: if the ad set fails, the next try reuses this (paused) campaign.
    await setNamedayAdsSettings({ campaignId, applied: { enabled: false, budget: s.budget } });
  }
  // Meta takes Facebook stories only next to Facebook feed or Instagram stories: with no Instagram
  // account (not set, nor linked to the page) the ad set adds the Facebook feed.
  const adset = await graph(cfg, `${cfg.account}/adsets`, {
    name: "Imieniny – relacje i rolki, Polska",
    campaign_id: campaignId,
    status: "ACTIVE",
    optimization_goal: "LANDING_PAGE_VIEWS",
    billing_event: "IMPRESSIONS",
    destination_type: "WEBSITE",
    targeting: {
      geo_locations: { countries: ["PL"] },
      age_min: 25,
      age_max: 65,
      publisher_platforms: cfg.instagramId ? ["facebook", "instagram"] : ["facebook"],
      facebook_positions: cfg.instagramId ? ["story", "facebook_reels"] : ["feed", "story", "facebook_reels"],
      ...(cfg.instagramId ? { instagram_positions: ["story", "reels"] } : {}),
      targeting_automation: { advantage_audience: 1 },
    },
    ...(await dsaNames(cfg)),
  });
  const adsetId = String(adset.id);
  await setNamedayAdsSettings({ adsetId });
  return { campaignId, adsetId };
}

function adLink(name: string): string {
  const tag = name.toLocaleLowerCase("pl-PL").normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");
  return `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/?utm_source=facebook&utm_medium=paid_imieniny&utm_campaign=${encodeURIComponent(tag)}#zamow`;
}

function adText(name: string, gender: NamedayGender): string {
  const pron = gender === "male" ? "mu" : "jej";
  const forWhom = gender === "male" ? "niego" : "niej";
  return `🎉 Dziś imieniny obchodzi ${name}! Złóż ${pron} życzenia w wyjątkowy sposób: piosenka z teledyskiem dla ${forWhom} 🎵`;
}

/** One card as an ad: the image uploaded to the account, a link creative and the ad itself. */
async function createCardAd(cfg: AdsConfig, adsetId: string, date: string, card: NamedayCard): Promise<string> {
  if (!card.image) throw new Error("Brak obrazu karty.");
  const png = await downloadFromStorage(card.image);
  const fileName = `imieniny-${date}-${card.slot.replace(":", "")}.png`;
  const images = (await graph(cfg, `${cfg.account}/adimages`, { bytes: png.toString("base64"), name: fileName })).images as Record<string, { hash: string }>;
  const hash = Object.values(images ?? {})[0]?.hash;
  if (!hash) throw new Error("Meta nie zwróciła obrazu reklamy.");
  const link = adLink(card.name);
  const creative = await graph(cfg, `${cfg.account}/adcreatives`, {
    name: `Imieniny ${date} ${card.name}`,
    object_story_spec: {
      page_id: cfg.pageId,
      ...(cfg.instagramId ? { instagram_user_id: cfg.instagramId } : {}),
      link_data: {
        image_hash: hash,
        link,
        message: adText(card.name, card.gender),
        name: `Dziś imieniny: ${card.name}`,
        call_to_action: { type: "ORDER_NOW", value: { link } },
      },
    },
  });
  const ad = await graph(cfg, `${cfg.account}/ads`, {
    name: `Imieniny ${date} ${card.slot} ${card.name}`,
    adset_id: adsetId,
    creative: { creative_id: String(creative.id) },
    // Purchases from our Pixel (and the server's Conversions API) are counted for the ad.
    tracking_specs: [{ "action.type": ["offsite_conversion"], fb_pixel: [META_PIXEL_ID] }],
    status: "ACTIVE",
  });
  return String(ad.id);
}

/** Applies the panel's switch and budget to our campaign (only when they changed). */
async function applySettings(cfg: AdsConfig, s: NamedayAdsSettings, campaignId: string): Promise<void> {
  if (s.applied?.enabled === s.enabled && s.applied?.budget === s.budget) return;
  await graph(cfg, campaignId, { status: s.enabled ? "ACTIVE" : "PAUSED", daily_budget: String(Math.round(s.budget * 100)) });
  await setNamedayAdsSettings({ applied: { enabled: s.enabled, budget: s.budget }, error: null, errorAt: null });
}

/**
 * One step, called by the name-day runner every minute: keeps the campaign in step with the
 * panel, pauses the ads of earlier days and, from 6:00, makes today's cards into ads.
 * After an error it waits 15 minutes before trying Meta again.
 */
export async function runNamedayAds(today: NamedayDay | null, hour: number, earlier: NamedayDay[], save: (d: NamedayDay) => Promise<void>): Promise<void> {
  let s = await getNamedayAdsSettings();
  if (!s.enabled && !s.campaignId) return;
  if (s.error && s.errorAt && Date.now() - Date.parse(s.errorAt) < 15 * 60_000) return;
  const cfg = adsConfig();
  cfg.instagramId ??= await linkedInstagram(cfg);
  try {
    const { campaignId, adsetId } = await ensureCampaign(cfg, s);
    s = await getNamedayAdsSettings();
    await applySettings(cfg, s, campaignId);
    if (s.error) await setNamedayAdsSettings({ error: null, errorAt: null });

    // Earlier days' ads stop at midnight.
    for (const day of earlier) {
      let changed = false;
      for (const c of day.cards) {
        if (!c.adId || c.adPaused) continue;
        try { await graph(cfg, c.adId, { status: "PAUSED" }); } catch (e) { console.error(`[nameday-ads] pause ${c.adId}:`, e instanceof Error ? e.message : e); }
        c.adPaused = true;
        changed = true;
      }
      if (changed) await save(day);
    }

    if (!s.enabled || !today || hour < ADS_START_HOUR) return;
    for (const card of today.cards) {
      if (card.adId || card.adError || !card.image) continue;
      try {
        card.adId = await createCardAd(cfg, adsetId, today.date, card);
        console.log(`[nameday-ads] ${today.date} ${card.name}: reklama ${card.adId}`);
      } catch (e) {
        if (e instanceof Error && e.message === DEV_MODE_MESSAGE) throw e; // whole account blocked: retried later, not marked on the card
        card.adError = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        console.error(`[nameday-ads] ${today.date} ${card.name}:`, card.adError);
      }
      await save(today);
    }
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 400);
    console.error("[nameday-ads]", message);
    await setNamedayAdsSettings({ error: message, errorAt: new Date().toISOString() });
  }
}
