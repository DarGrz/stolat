import { senderGenitive } from "@/lib/names";
import { CHRISTMAS_LYRICS, SANTA_LYRICS, isChristmasSong } from "@/lib/christmas-song";
import { after } from "next/server";
import { ENSEMBLES } from "@/lib/ensembles";
import Stripe from "stripe";
import { createHash } from "crypto";
import { execFile } from "child_process";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import { occasionProps } from "@/lib/occasion-props";
import { evenOutLoop } from "@/workflows/production/loop-clip";
import { duetVocalTags, lipSyncPrompt, planLipSync, LIP_CLIP_SECONDS, type LipOverlay } from "@/workflows/production/lip-sync";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG } from "@/lib/config";
import { LIKENESS, photoCardPeople, playfulCardPrompt, playfulPerson, tenderCardPrompt, tenderPhotoCardPrompt, usesPlayfulCard, usesTenderCard } from "@/workflows/production/card-moods";
import { decryptSecret } from "@/lib/security/crypto";
import { downloadFromStorage, signedStorageUrl, uploadToStorage } from "@/lib/storage";
import { generateSongLyrics } from "@/services/lyrics/lyrics-service";
import { ALIGNED_PROVIDERS, getAlignedWords, getBackupMusicProviders, getMusicProvider, musicProviderFor, type AlignedProvider, type MusicJobResult, type MusicSubmitInput } from "@/services/music/music-service";
import {
  animateGraphic,
  ensureRatio,
  generateGraphic,
  generateSceneImage,
  verifySceneAnatomy,
  toThumbnailJpeg,
  verifyGraphicText,
  verifyLetteringKept,
  type ProviderUsage,
} from "@/services/visuals/visual-service";
import {
  generateDailySongLyricsWithOpenAI,
  generateFreeSongLyricsWithOpenAI,
  generateLyricsWithOpenAI,
  generateYouTubeMetaWithOpenAI,
  inflectCardLinesWithOpenAI,
  pickLyricImagesWithOpenAI,
  editImageWithOpenAI,
  getOpenAI,
} from "@/services/openai/openai-service";
import {
  buildAnimationPrompt,
  buildGraphicPrompt,
  buildMusicStyle,
  buildScenePrompt,
  recipientProfile,
  RECIPIENT_PROFILES,
  resolveRecipientType,
  SCENE_MAX_AGE,
  shortCardWish,
  selectPerformance,
  CLASSIC_POP,
  type CardDedication,
} from "@/workflows/production/profiles";
import sharp from "sharp";
import { PRICES, addCost } from "@/lib/costs";
import { FORM_SCENE_LOOK, formCardBackgroundPrompt, formCardPhotoPrompt, type FormCardText } from "@/lib/form-card";
import { generateImageWithGemini } from "@/services/visuals/visual-service";
import { commentOnYouTubeVideo, uploadYouTubeVideo } from "@/services/youtube/youtube-service";
import { sendSongReadyEmail } from "@/services/email/email-service";
import { publishFacebookOrder } from "@/workflows/production/facebook";
import { facebookFilmUrl } from "@/workflows/production/facebook-film-url";
import type { SocialKind } from "@/lib/facebook-publication";
import { buildStoryTimeline, lyricPassages, lyricRole, type SceneRole } from "@/workflows/production/timeline";
import { fill, type AiConfig } from "@/lib/ai-config/schema";
import { aiConfigForOrder } from "@/lib/ai-config/store";
import { surpriseScene } from "@/lib/surprise-gifts";
import { findProfanity } from "@/lib/moderation/profanity";
import { filmUrl } from "@/lib/share-link";
import { moderateFields } from "@/lib/moderation/moderate";
import { SONG_BAND, type OrderRecord } from "@/types/order";

/** "Obejrzyj swój film" in the delivery e-mail: the film page with the buttons for sending the wishes. */
function sendWishesLink(order: OrderRecord): { pageUrl: string } | undefined {
  try {
    return { pageUrl: `${filmUrl(order.id)}?wyslij=1` };
  } catch (err) {
    console.error(`[pipeline] ${order.id} film page link skipped:`, err instanceof Error ? err.message : err);
    return undefined;
  }
}

/**
 * Fully automatic production pipeline. Each call to `advanceProduction` runs at most ONE
 * step, guarded by an atomic state claim, so it is safe to trigger it from several places
 * (payment, Kie callback, status page polling, watchdog) at the same time.
 *
 *   paid ─▶ lyrics_generating ─▶ lyrics_ready            (lyrics + music job submitted)
 *   lyrics_ready ─▶ audio_generating ─▶ audio_review      (image, clip, title, thumbnail; waiting for audio)
 *   audio_review ─▶ video_rendering ─▶ video_review       (audio ready → FFmpeg worker render)
 *   video_review ─▶ youtube_uploading ─▶ published        (YouTube upload)
 *   published ─▶ email_sending ─▶ completed               (customer e-mail)
 */

const MAX_ATTEMPTS = 3;
/** In-progress steps older than this are considered crashed and retried. */
export const STALE_MS = 10 * 60 * 1000;
/** How often a running step refreshes its updated_at (well below STALE_MS). */
const HEARTBEAT_MS = 60 * 1000;

type State = NonNullable<OrderRecord["productionState"]>;

const IN_PROGRESS_TO_RETRY: Partial<Record<State, State>> = {
  lyrics_generating: "paid",
  audio_generating: "lyrics_ready",
  video_rendering: "audio_review",
  youtube_uploading: "video_review",
  email_sending: "published",
};

export function internalSecret(): string {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.TOKEN_ENCRYPTION_KEY || "";
  return createHash("sha256").update(`slc-internal:${base}`).digest("hex");
}

function internalBaseUrl(): string {
  if (process.env.VERCEL_URL && process.env.VERCEL_ENV !== "production") {
    return `https://${process.env.VERCEL_URL}`;
  }
  return APP_CONFIG.siteUrl.replace(/\/$/, "");
}

/**
 * POST to our own site with the internal secret. Follows redirects by hand (e.g.
 * stolatci.pl → https://www.stolatci.pl) only within the same site: fetch drops the
 * Authorization header on such redirects, which made the call fail with 401.
 */
export async function postInternal(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  let url = new URL(path, `${internalBaseUrl()}/`);
  const site = url.hostname.replace(/^www\./, "");
  for (let hop = 0; hop < 3; hop++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${internalSecret()}` },
      body: JSON.stringify(body),
      signal,
      redirect: "manual",
    });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    const next = new URL(location, url);
    if (next.hostname.replace(/^www\./, "") !== site) throw new Error(`Przekierowanie na inny adres: ${next.hostname}`);
    url = next;
  }
  throw new Error("Zbyt wiele przekierowań przy wywołaniu wewnętrznym.");
}

async function triggerFailure(response: Response, endpoint: string, orderId: string, stage: string): Promise<Error> {
  const vercelError = response.headers.get("x-vercel-error");
  const safeVercelError = vercelError && /^[A-Z0-9_]{1,80}$/.test(vercelError) ? vercelError : null;
  let knownBodyCode: string | null = null;
  try {
    const body = await response.text();
    if (body.includes("INFINITE_LOOP_DETECTED")) knownBodyCode = "INFINITE_LOOP_DETECTED";
  } catch {
    console.error("[production-trigger] Failed to read response body:", endpoint, orderId, stage);
  }
  console.error("[production-trigger]", {
    endpoint,
    orderId,
    stage,
    status: response.status,
    vercelError: safeVercelError,
    responseCode: knownBodyCode,
  });
  return new Error(`${stage} trigger returned HTTP ${response.status}`);
}

/** A step currently running (its claim is held); stale ones are recovered by advanceProduction. */
export function isInProgressState(state: string): boolean {
  return Boolean(IN_PROGRESS_TO_RETRY[state as State]);
}

/**
 * With the production runner (a long-running worker polling the queue) the web app only
 * records orders: no in-request runs and no HTTP triggers.
 */
export function runnerEnabled(): boolean {
  return process.env.PRODUCTION_RUNNER === "true";
}

/** Triggers the next pipeline step in a fresh serverless invocation (returns quickly). */
export async function kickProduction(orderId: string): Promise<void> {
  if (runnerEnabled()) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await postInternal("/api/production/advance", { orderId }, controller.signal);
    if (!response.ok) throw await triggerFailure(response, "/api/production/advance", orderId, "Production");
  } catch (err) {
    console.error("[pipeline] kick failed:", orderId, err);
  } finally {
    clearTimeout(timer);
  }
}

export async function kickFacebookPublication(orderId: string, kind: SocialKind): Promise<void> {
  if (!socialEnabled(kind)) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await postInternal("/api/production/facebook", { orderId, kind }, controller.signal);
    if (!response.ok) throw await triggerFailure(response, "/api/production/facebook", orderId, `Facebook ${kind}`);
  } catch (error) {
    console.error("[facebook] trigger failed:", orderId, kind, error);
  } finally {
    clearTimeout(timer);
  }
}

function socialEnabled(kind: SocialKind): boolean {
  const flag = kind === "tiktok" ? "TIKTOK_PUBLISH_ENABLED" : kind === "instagram" ? "INSTAGRAM_PUBLISH_ENABLED" : "FACEBOOK_PUBLISH_ENABLED";
  return process.env[flag] === "true";
}

/**
 * Publishes to Facebook inside the current invocation. Calling our own endpoint from a
 * pipeline step chains too many self-invocations and Vercel rejects it (HTTP 508).
 */
async function publishFacebookInProcess(orderId: string, kind: SocialKind): Promise<void> {
  if (!socialEnabled(kind)) return;
  try {
    await publishFacebookOrder(orderId, kind);
  } catch (error) {
    console.error("[facebook] publication failed:", orderId, kind, error);
  }
}

function occasionLabel(order: OrderRecord): string {
  if (order.occasionType === "custom") return order.customOccasion || "Bez szczególnej okazji";
  return order.occasionType === "imieniny" ? "Imieniny" : "Urodziny";
}

function setFulfillment(order: OrderRecord, state: State) {
  const map: Partial<Record<State, OrderRecord["fulfillmentStatus"]>> = {
    lyrics_generating: "generating_lyrics",
    lyrics_ready: "generating_assets",
    audio_generating: "generating_assets",
    audio_review: "generating_assets",
    video_rendering: "rendering",
    video_review: "rendering",
    youtube_uploading: "rendering",
    published: "rendering",
    email_sending: "rendering",
    completed: "completed",
    failed: "failed",
  };
  order.fulfillmentStatus = map[state] ?? order.fulfillmentStatus;
}

async function save(order: OrderRecord, state: State, patch?: Partial<OrderRecord>) {
  Object.assign(order, patch);
  order.productionState = state;
  setFulfillment(order, state);
  order.updatedAt = new Date().toISOString();
  await orderStore.saveAsync(order);
}

async function fail(order: OrderRecord, retryState: State, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const attempts = (order.pipelineAttempts ?? 0) + 1;
  console.error(`[pipeline] ${order.id} step failed (attempt ${attempts}):`, message);
  const giveUp = attempts >= MAX_ATTEMPTS;
  await save(order, giveUp ? "failed" : retryState, {
    pipelineAttempts: attempts,
    lastError: message.slice(0, 500),
  });
  return !giveUp;
}

// ─── Steps ──────────────────────────────────────────────────────────────────

function logUsage(order: OrderRecord, step: string, u: ProviderUsage | (Omit<ProviderUsage, "provider"> & { provider?: "openai" })) {
  addCost(order, {
    step,
    provider: u.provider ?? "openai",
    model: u.model,
    inputTokens: u.inputTokens || undefined,
    outputTokens: u.outputTokens || undefined,
    usd: u.usd,
  });
}

async function stepLyricsAndMusic(order: OrderRecord, cfg: AiConfig) {
  await save(order, "lyrics_ready", await lyricsAndMusic(order, cfg, (o) => orderStore.saveAsync(o).then(() => undefined)));
}

/**
 * Orders the music from the first provider (Kie); when it is down or refuses (e.g. its domain
 * unreachable, out of credits), from the backups in turn (sunoapi.org, then MusicAPI) with the
 * same lyrics and style.
 */
export async function submitMusic(provider: ReturnType<typeof getMusicProvider>, request: MusicSubmitInput): Promise<MusicJobResult> {
  let job: MusicJobResult;
  try {
    job = await provider.submit(request);
  } catch (err) {
    job = { provider: provider.name, providerJobId: "", status: "failed", estimatedCostUsd: 0, licenseVersion: "", error: err instanceof Error ? err.message : String(err) };
  }
  if (job.status !== "failed") return job;
  const errors = [job.error || provider.name];
  for (const backup of getBackupMusicProviders(provider)) {
    console.warn(`[music] ${request.orderId}: ${errors.at(-1)}; ordering from ${backup.name}.`);
    let next: MusicJobResult;
    try {
      next = await backup.submit(request);
    } catch (err) {
      next = { provider: backup.name, providerJobId: "", status: "failed", estimatedCostUsd: 0, licenseVersion: "", error: err instanceof Error ? err.message : String(err) };
    }
    if (next.status !== "failed") return next;
    errors.push(next.error || backup.name);
  }
  throw new Error(errors.join("; ") || "Zlecenie muzyki nie powiodło się.");
}

/** Saves the order between sub-steps. The song preview (song-preview.ts) passes a careful one. */
export type Persist = (order: OrderRecord) => Promise<void>;

/**
 * Lyrics (reused when already written) and the music order. Returns the fields to save with
 * the next state. Also used before payment for the song preview: the same song is then
 * used for the film.
 */
export async function lyricsAndMusic(order: OrderRecord, cfg: AiConfig, persist: Persist): Promise<Partial<OrderRecord>> {
  const type = resolveRecipientType(order.recipientType, order.recipientName);
  const profile = recipientProfile(cfg, type);
  const provider = getMusicProvider();
  if (provider.name === "mock" && process.env.NODE_ENV === "production") {
    throw new Error("Brak dostawcy muzyki (ustaw KIE_API_KEY lub MUSICAPI_AI_KEY).");
  }
  // Customer films are made without singers (a clean card looks best). CUSTOMER_PERFORMERS=true
  // draws them like "Losowo" in the admin panel (solo, duet or with a band; the lead is the
  // opposite sex of the recipient). Admin films keep the choice made in the panel.
  if (!order.performance && !order.createdByAdmin && !order.motif && process.env.CUSTOMER_PERFORMERS === "true") {
    order.performance = order.musicJob
      ? { kind: "solo", lead: profile.vocal }
      : selectPerformance(order.id, profile.vocal);
    if (order.assets?.scenes?.length || order.assets?.verticalClip) {
      order.assets = { ...order.assets, scenes: undefined, verticalClip: undefined, short9x16: undefined };
    }
    await persist(order);
  }
  const performance = order.performance;
  const perspective = performance?.kind === "duet"
    ? fill(cfg.lyrics.duetPerspective, { perspective: profile.perspective.replace(/^Śpiewa (?:mężczyzna|kobieta)[^.]*\.\s*/, "") })
    : profile.perspective;

  // 1. Lyrics — OpenAI (Gemini only as a fallback when no OpenAI key is configured).
  // Reused on retry: a failed music submission never regenerates the text.
  if (!order.lyricsResult?.lyrics) {
    if (order.freeSong?.daily) {
      // "Piosenki dnia": a short song (chorus, verse, chorus) with one simple piece of advice.
      const res = await generateDailySongLyricsWithOpenAI(cfg, {
        title: order.freeSong.title,
        theme: order.freeSong.theme,
        musicStyle: order.customPrompts?.music ?? "",
      });
      res.usage.forEach((u) => logUsage(order, "lyrics", u));
      order.freeSong = { ...order.freeSong, daily: { ...order.freeSong.daily, tip: res.tip || undefined } };
      order.lyricsResult = {
        provider: "openai",
        title: res.title,
        lyrics: res.lyrics,
        musicPrompt: "",
        animationPrompt: "",
        mood: order.mood,
        promptVersion: "daily-song-2026-12",
        seed: order.id.replace(/-/g, "").slice(0, 16),
        validation: { ok: res.errors.length === 0, errors: res.errors, similarityScore: 0, attempts: res.attempts },
      };
    } else if (order.freeSong) {
      const res = await generateFreeSongLyricsWithOpenAI(cfg, {
        title: order.freeSong.title,
        theme: order.freeSong.theme,
        musicStyle: order.customPrompts?.music ?? "",
        mood: order.mood,
        extraInstructions: order.customPrompts?.lyrics,
      });
      res.usage.forEach((u) => logUsage(order, "lyrics", u));
      order.lyricsResult = {
        provider: "openai",
        title: res.title,
        lyrics: res.lyrics,
        musicPrompt: "",
        animationPrompt: "",
        mood: order.mood,
        promptVersion: "free-song-2026-12",
        seed: order.id.replace(/-/g, "").slice(0, 16),
        validation: { ok: res.errors.length === 0, errors: res.errors, similarityScore: 0, attempts: res.attempts },
      };
    } else if (getOpenAI()) {
      const res = await generateLyricsWithOpenAI(cfg, {
        recipientName: order.recipientName,
        vocative: order.nameForms?.vocative,
        occasion: order.occasionType === "custom" && !order.customOccasion ? undefined : occasionLabel(order),
        relation: profile.relation,
        age: order.age,
        hobbies: order.hobbies,
        dedication: order.senderName,
        mood: order.mood,
        perspective,
        extraInstructions: lyricsHints(order),
      });
      res.usage.forEach((u) => logUsage(order, "lyrics", u));
      order.lyricsResult = {
        provider: "openai",
        title: res.title,
        lyrics: res.lyrics,
        musicPrompt: "",
        animationPrompt: "",
        mood: order.mood,
        promptVersion: "openai-2026-11",
        seed: order.id.replace(/-/g, "").slice(0, 16),
        validation: { ok: res.errors.length === 0, errors: res.errors, similarityScore: 0, attempts: res.attempts },
      };
    } else {
      const lyrics = await generateSongLyrics(cfg, {
        occasionType: order.occasionType,
        customOccasion: order.customOccasion,
        recipientName: order.recipientName,
        senderName: order.senderName,
        age: order.age,
        hobbies: [order.hobbies, lyricsHints(order)].filter(Boolean).join(". ") || undefined,
        musicStyle: "biesiadna",
        mood: order.mood,
        vocalPreference: performance?.kind === "duet" ? "duet" : performance?.lead ?? profile.vocal,
        singerPerspective: perspective,
      });
      addCost(order, { step: "lyrics", provider: "gemini", model: cfg.models.geminiText, usd: PRICES.geminiTextFlat() });
      order.lyricsResult = lyrics;
    }
    // Never sing vulgar words: drop the text and let the step retry with new lyrics.
    const vulgar = findProfanity(`${order.lyricsResult.title}\n${order.lyricsResult.lyrics}`);
    if (vulgar.length) {
      order.lyricsResult = undefined;
      throw new Error(`Tekst piosenki zawierał wulgaryzmy (${vulgar.join(", ")}) — powstanie nowy.`);
    }
    await persist(order);
  }

  // A free song: the chosen voice sings even when no performers are on the card.
  const voice = order.freeSong && !performance
    ? { kind: order.freeSong.voice === "duet" ? "duet" as const : "solo" as const, lead: order.freeSong.voice === "male" ? "male" as const : "female" as const }
    : performance;
  // Customer songs: the music of 10.12 (config v12 = v15: warm 80s/90s Polish pop, 124 BPM, the mood's
  // tempo), whatever config is active (owner's choice, 2026-12-11 evening); admin films keep the config's.
  const customerSong = !order.createdByAdmin && !order.performance && !order.freeSong;
  const musicCfg = customerSong ? { ...cfg, music: { ...cfg.music, ...CLASSIC_POP } } : cfg;
  const music = buildMusicStyle(musicCfg, profile, order.occasionType === "custom" && !order.customOccasion, voice, order.customPrompts?.music, !order.freeSong && isChristmasSong(order), order.mood);
  const lyrics = order.lyricsResult;
  const request: MusicSubmitInput = {
    orderId: order.id,
    title: lyrics.title,
    // A duet: who sings what, so the chorus (shown with moving lips) is sung by both.
    lyrics: voice?.kind === "duet" ? duetVocalTags(lyrics.lyrics, voice.lead) : lyrics.lyrics,
    musicPrompt: music.style,
    excludeStyles: music.exclude,
    model: cfg.models.music,
  };
  const job = await submitMusic(provider, request);
  if (job.provider === "musicapi") {
    const credits = PRICES.musicApiCreditsPerSong();
    addCost(order, { step: "music", provider: "musicapi", model: cfg.models.music, credits, usd: credits * PRICES.musicApiUsdPerCredit() });
  } else if (job.provider === "sunoapi") {
    const credits = PRICES.sunoApiCreditsPerSong();
    addCost(order, { step: "music", provider: "sunoapi", model: cfg.models.music, credits, usd: credits * PRICES.sunoApiUsdPerCredit() });
  } else {
    const credits = PRICES.kieCreditsPerSong();
    addCost(order, { step: "music", provider: "kie", model: cfg.models.music, credits, usd: credits * PRICES.kieUsdPerCredit() });
  }

  return {
    recipientType: type,
    lyricsResult: { ...lyrics, musicPrompt: music.style },
    musicJob: {
      provider: job.provider,
      providerJobId: job.providerJobId,
      status: job.status,
      audioUrl: job.audioUrl,
      licenseVersion: job.licenseVersion,
      tracks: job.tracks,
      selectedTrackIndex: job.recommendedTrackIndex ?? 0,
    },
    jobIds: { ...order.jobIds, music: job.providerJobId },
    costs: order.costs,
    lastError: undefined,
  };
}

/** The admin's lyrics hints, plus the Christmas and Santa hints. */
function lyricsHints(order: OrderRecord): string | undefined {
  return [
    order.customPrompts?.lyrics,
    isChristmasSong(order) ? CHRISTMAS_LYRICS : undefined,
    order.performance?.ensemble === "mikolaj" ? SANTA_LYRICS : undefined,
  ].filter(Boolean).join("\n") || undefined;
}

type Orientation = "horizontal" | "vertical";

/** Performers shown on this orientation's graphic: none when they were dropped after failed checks. */
function performanceFor(order: OrderRecord, orientation: Orientation): OrderRecord["performance"] {
  // A photo card shows the recipient (and their companion), never singers or musicians.
  if (order.photo) return undefined;
  const dropped = orientation === "vertical" ? order.assets?.withoutPerformers9x16 : order.assets?.withoutPerformers16x9;
  return dropped ? undefined : withOccasionProps(order);
}

/** The order's performers with what they hold and the setting for its occasion (used only by a config with propsLook). */
export function withOccasionProps(order: OrderRecord): OrderRecord["performance"] {
  return order.performance && { ...order.performance, props: occasionProps(order) };
}

/** Solemn and moving songs get the classic greeting-card look; the others the YouTube-thumbnail look (funny and moving songs' plain cards have their own short prompts: card-moods.ts). */
export function cardStyleFor(cfg: AiConfig, mood: string | undefined): AiConfig {
  if (mood !== "uroczysta" && mood !== "wzruszajaca") return cfg;
  const { horizontal, ...classic } = cfg.cardClassic;
  return { ...cfg, card: { ...cfg.card, ...classic, horizontal: { ...cfg.card.horizontal, ...horizontal } } };
}

/** The lettering of the order's card. */
function cardDedication(order: OrderRecord): CardDedication {
  return order.freeSong ? {
    recipient: order.freeSong.title,
    cover: { title: order.freeSong.title, band: SONG_BAND },
  } : {
    recipient: order.recipientName.trim(),
    // "z okazji imienin" — standard occasions in lowercase; a custom occasion stays as typed.
    occasion: order.occasionType === "custom"
      ? order.customOccasion || undefined
      : occasionLabel(order).toLocaleLowerCase("pl"),
    birthdayAge: order.occasionType === "urodziny" ? order.age ?? undefined : undefined,
    sender: order.senderName?.trim() || undefined,
    lines: order.cardLines,
  };
}

/** The lettering of the default card: the inflected lines, or plain ones when inflection failed. */
async function formCardText(order: OrderRecord, cfg: AiConfig): Promise<FormCardText> {
  await inflectCardLines(order, cfg);
  const d = cardDedication(order);
  const lines = order.cardLines;
  const plainOccasion = order.occasionType === "urodziny" ? "z okazji urodzin" : order.occasionType === "imieniny" ? "z okazji imienin" : undefined;
  return {
    recipient: lines?.recipient ?? `dla ${order.nameForms?.genitive ?? d.recipient}`,
    occasion: lines ? lines.occasion : plainOccasion,
    sender: lines ? lines.sender : d.sender ? `od ${d.sender}` : undefined,
    wish: shortCardWish(cfg, d.occasion),
  };
}

const FORM_CARD_TRIES = 2;

/** The default card ("Jak w podglądzie", order.cardLook "form"): a light photo with our own lettering. */
async function produceFormCard(order: OrderRecord, cfg: AiConfig): Promise<Buffer> {
  const text = await formCardText(order, cfg);
  const prompt = formCardBackgroundPrompt({ occasionType: order.occasionType, customOccasion: order.customOccasion, motif: order.motif?.kind });
  let picture: Buffer | undefined;
  let last: unknown;
  for (let i = 0; i < FORM_CARD_TRIES && !picture; i++) {
    try {
      picture = await generateImageWithGemini(cfg, prompt, "16:9");
      logUsage(order, "graphic", { provider: "gemini", model: cfg.models.geminiImage, inputTokens: 0, outputTokens: 0, usd: PRICES.geminiImageFlat() });
    } catch (e) {
      last = e;
    }
  }
  if (!picture) throw last instanceof Error ? last : new Error("Nie udało się narysować tła kartki.");
  const { renderFormCard } = await import("@/lib/form-card/render");
  return renderFormCard(picture, text);
}

/** "Teledysk z Twoich zdjęć" in the default look: the people from the photos in the scene, our lettering below. */
async function produceFormPhotoCard(order: OrderRecord, cfg: AiConfig, references: Buffer[]): Promise<Buffer> {
  const photo = order.photo!;
  const text = await formCardText(order, cfg);
  const prompt = formCardPhotoPrompt(
    { occasionType: order.occasionType, customOccasion: order.customOccasion, motif: order.motif?.kind },
    {
      recipientGender: RECIPIENT_PROFILES[resolveRecipientType(order.recipientType, order.recipientName)].recipientGender,
      age: order.age,
      companion: photo.companion === "self" && !photo.self ? "none" : photo.companion,
      romantic: romanticOrder(order),
      likeness: LIKENESS,
    },
  );
  const res = await editImageWithOpenAI(cfg, prompt, references, "horizontal");
  logUsage(order, "photo-card", res.usage);
  const { renderFormCard } = await import("@/lib/form-card/render");
  return renderFormCard(await ensureRatio(res.image, 16 / 9), text);
}

const PHOTO_CARD_ATTEMPTS = 3;

/** A couple's occasion, or the song is for a partner: the companion on a photo card is the partner. */
export function romanticOrder(order: Pick<OrderRecord, "customOccasion" | "recipientType" | "occasionType">): boolean {
  return ["zona", "maz", "partnerka", "partner"].includes(order.recipientType ?? "")
    || (order.occasionType === "custom" && /rocznic|ślub|slub|walentyn|zaręczyn|zareczyn|wesel/i.test(order.customOccasion ?? ""));
}

/**
 * "Karta ze zdjęcia": the playful party card (a moving song: a calm evening at home) with the
 * recipient's face from the customer's photo (and the customer's, or an invented person, next to
 * them), checked for its lettering like any card. Made before payment for the order page; production reuses it.
 */
export async function producePhotoCard(order: OrderRecord, baseCfg: AiConfig, orientation: Orientation = "horizontal"): Promise<Buffer> {
  const photo = order.photo;
  if (!photo?.recipient) throw new Error("Brak zdjęcia jubilata.");
  const cfg = cardStyleFor(baseCfg, order.mood);
  const toPng = (b: Buffer) => sharp(b).png().toBuffer();
  const references = await Promise.all([photo.recipient, ...(photo.companion === "self" && photo.self ? [photo.self] : [])]
    .map(async (path) => toPng(await downloadFromStorage(path))));
  if (order.cardLook === "form" && orientation === "horizontal") return produceFormPhotoCard(order, cfg, references);
  const dedication = cardDedication(order);
  // A moving song: a calm evening at home with gold lettering, no party hat and no balloons.
  const tender = order.mood === "wzruszajaca";
  const who = photoCardPeople({
    recipientName: order.recipientName,
    recipientGender: RECIPIENT_PROFILES[resolveRecipientType(order.recipientType, order.recipientName)].recipientGender,
    age: order.age,
    companion: photo.companion === "self" && !photo.self ? "none" : photo.companion,
    romantic: romanticOrder(order),
    partyHat: !tender && (order.occasionType === "urodziny" || order.occasionType === "imieniny"),
    motif: tender && order.motif?.kind === "balony" ? undefined : order.motif?.kind,
  });
  const prompt = tender ? tenderPhotoCardPrompt(cfg, { dedication, orientation, who }) : playfulCardPrompt(cfg, { dedication, orientation, who });
  const step = orientation === "vertical" ? "photo-card-9x16" : "photo-card";
  let image: Buffer | undefined;
  for (let attempt = 1; attempt <= PHOTO_CARD_ATTEMPTS; attempt++) {
    const res = await editImageWithOpenAI(cfg, prompt, references, orientation);
    logUsage(order, step, res.usage);
    image = await ensureRatio(res.image, orientation === "vertical" ? 9 / 16 : 16 / 9);
    const check = await verifyGraphicText(cfg, image, dedication, undefined, true);
    logUsage(order, `${step}-check`, check.usage);
    if (check.ok) return image;
    const reason = (check.read || "").replace(/\s+/g, " ").slice(0, 400);
    console.warn(`[pipeline] ${order.id} photo card rejected (${attempt}/${PHOTO_CARD_ATTEMPTS}): ${reason}`);
    order.graphicRejections = [...(order.graphicRejections ?? []), { orientation, performers: false, attempt, reason, at: new Date().toISOString() }].slice(-20);
  }
  console.warn(`[pipeline] ${order.id}: photo card failed every text check — using the last one.`);
  return image!;
}

/**
 * Graphic with typography, verified by a vision model: 3 attempts with the performers,
 * then 3 attempts of a plain card without them. No lettering is added by us — when every
 * check fails, the last plain card is used as generated.
 */
async function produceGraphic(
  order: OrderRecord,
  orientation: Orientation,
  baseCfg: AiConfig,
): Promise<{ image: Buffer; withPerformers: boolean }> {
  // The default card of a customer's order: the form's look, our own lettering (no text checks).
  if (order.cardLook === "form" && orientation === "horizontal" && !order.performance && !order.freeSong) {
    return { image: await produceFormCard(order, baseCfg), withPerformers: false };
  }
  const cfg = cardStyleFor(baseCfg, order.mood);
  const dedication = cardDedication(order);
  const step = orientation === "vertical" ? "graphic-9x16" : "graphic";
  const customScene = order.customPrompts?.graphic
    ?? (order.freeSong ? `A scene that illustrates this song: ${JSON.stringify(order.freeSong.theme)}, in the mood of its music: ${JSON.stringify(order.customPrompts?.music ?? "")}.` : motifScene(order));
  const lineups = order.performance ? [withOccasionProps(order), undefined] : [undefined];
  // A funny song: the short party prompt (with a laughing adult when the scene allows one).
  const playful = usesPlayfulCard(order);
  const person = playfulPerson(order);
  // A moving song: the short, calm still-life prompt.
  const tender = usesTenderCard(order);
  let image: Buffer | undefined;
  for (const performance of lineups) {
    // Plain retries of a performer order get their own seeds; other orders keep the original ones.
    const seedPrefix = order.performance && !performance ? `${orientation}:plain` : orientation;
    for (let attempt = 1; attempt <= cfg.production.cardAttemptsPerLineup; attempt++) {
      // A plain card of a musicians order shows their instruments (not the default cake).
      const scene = !performance && order.performance?.ensemble ? ENSEMBLES[order.performance.ensemble].fallback : customScene;
      const seed = `${order.id}:${seedPrefix}:${attempt}`;
      // The new looks: a plain card, or one with a band or character (ensemble), never singers.
      const moodCard = !performance || Boolean(performance.ensemble);
      const playfulPrompt = !moodCard ? undefined
        : playful ? playfulCardPrompt(cfg, { dedication, orientation, scene, person: performance ? undefined : person, performance })
        : tender ? tenderCardPrompt(cfg, { dedication, orientation, scene, performance })
        : undefined;
      const res = playfulPrompt
        ? await generateGraphic(cfg, playfulPrompt, orientation)
        : await generateGraphic(
          cfg,
          buildGraphicPrompt(cfg, { dedication, seed, hobbies: order.hobbies, orientation, performance, customScene: scene, age: order.age }),
          orientation
        );
      logUsage(order, step, res.usage);
      const check = await verifyGraphicText(cfg, res.image, dedication, performance, (Boolean(customScene) && scene === customScene) || Boolean(playful && playfulPrompt && person && !performance));
      logUsage(order, `${step}-check`, check.usage);
      image = res.image;
      if (check.ok) return { image, withPerformers: Boolean(performance) };
      const reason = (check.read || "").replace(/\s+/g, " ").slice(0, 400);
      console.warn(`[pipeline] ${order.id} ${orientation} card rejected (${performance ? "performers" : "plain"} ${attempt}/3): ${reason}`);
      order.graphicRejections = [
        ...(order.graphicRejections ?? []),
        { orientation, performers: Boolean(performance), attempt, reason, at: new Date().toISOString() },
      ].slice(-20);
    }
    if (performance) {
      console.warn(`[pipeline] ${order.id} ${orientation}: text check failed 3× with performers — trying a plain card.`);
    }
  }
  console.warn(`[pipeline] ${order.id} ${orientation}: text check failed on every attempt — using the last card.`);
  return { image: image!, withPerformers: false };
}

const CARD_ANIMATION_ATTEMPTS = 3;

/**
 * The card animation, checked against the card: a video model sometimes redraws the card
 * instead of animating it (other lettering style, other characters). Up to 3 tries; if every
 * try changed the card, the last clip is used, so delivery never stops. The check needs FFmpeg,
 * so it runs only in the production runner.
 */
async function animateCardChecked(order: OrderRecord, cfg: AiConfig, graphic: Buffer, orientation: Orientation, seconds: number, step: string) {
  let clip: Awaited<ReturnType<typeof animateGraphic>> | undefined;
  for (let attempt = 1; attempt <= CARD_ANIMATION_ATTEMPTS; attempt++) {
    // The card is also the last frame: the film loops the clip without a jump.
    clip = await animateGraphic(cfg, graphic, animationPromptFor(order, seconds, orientation, cfg), seconds, { loop: true });
    addCost(order, { step, provider: "gemini", model: clip.model, seconds: clip.seconds, usd: clip.usd });
    if (!localRenderer) return clip;
    const frames = await clipFrames(clip.video, [1, seconds / 2, -1]);
    const check = await verifyLetteringKept(cfg, graphic, frames);
    logUsage(order, `${step}-check`, check.usage);
    if (check.ok) return { ...clip, video: await evenOut(order, clip.video) };
    console.warn(`[pipeline] ${order.id} ${orientation}: the animation changed the card (${attempt}/${CARD_ANIMATION_ATTEMPTS}): ${check.read.replace(/\s+/g, " ").slice(0, 200)}`);
  }
  console.warn(`[pipeline] ${order.id} ${orientation}: every animation changed the card — using the last one.`);
  return { ...clip!, video: await evenOut(order, clip!.video) };
}

/** The looped clip's slow start and end sped up (loop-clip.ts); any FFmpeg trouble keeps the clip as it is. */
async function evenOut(order: OrderRecord, video: Buffer): Promise<Buffer> {
  try {
    const { video: out, plan } = await evenOutLoop(video);
    if (plan) console.log(`[pipeline] ${order.id} loop: head ${plan.head}s ×2, tail ${plan.tail}s ×3, middle ×${plan.middleSpeed.toFixed(2)}`);
    return out;
  } catch (err) {
    console.warn(`[pipeline] ${order.id} loop even-out skipped:`, err instanceof Error ? err.message : err);
    return video;
  }
}

/** A photo card moves gently: the faces from the customer's photos must stay exactly the same. */
const PHOTO_CARD_MOTION = "Gentle and warm: the people keep exactly the same faces and features in every frame, with natural warm smiles and open eyes; they smile at each other or at the viewer and nod softly to the music; no grimaces, no talking, no laughing with closed eyes. Candle flames flicker, balloons and bunting sway gently, the camera stays still.";

function animationPromptFor(order: OrderRecord, seconds: number, orientation: Orientation, cfg: AiConfig): string {
  return buildAnimationPrompt(cfg, occasionLabel(order), seconds, performanceFor(order, orientation), {
    motion: order.customPrompts?.animation ?? (order.photo ? PHOTO_CARD_MOTION : undefined),
    // The customer's own motif may include people (e.g. a couple dancing); keep them moving.
    peopleAllowed: Boolean(order.customPrompts?.graphic || (order.motif?.kind === "wlasny" && order.motif.text) || playfulPerson(order) || order.photo),
  });
}

/**
 * The motif the customer chose in the form, as art direction for the card (cake, balloons
 * or their own idea). The person motifs are performers instead (set at checkout).
 */
export function looksLikeContact(text: string): boolean {
  return /@|https?:|www\.|\.(pl|com|eu|net)\b/i.test(text) || /(\d[\s-]?){7,}/.test(text);
}

export function motifScene(order: Pick<OrderRecord, "motif"> & Partial<Pick<OrderRecord, "hobbies">>): string | undefined {
  switch (order.motif?.kind) {
    case "tort": return "The main motif is a large, beautiful celebration cake in the foreground, decorated with lit candles and fresh flowers, the clear centre of attention.";
    case "choinka": return "The main motif is a beautifully decorated Christmas tree with warm fairy lights, red and gold baubles and a shining star on top, with a pile of colourfully wrapped gifts with ribbons beneath it, the clear centre of attention, a cosy festive mood.";
    case "roze": return "The main motif is a lavish bouquet of deep red roses wrapped in cream paper with a burgundy satin ribbon, the clear centre of attention.";
    case "balony": return "The main motif is a lavish bunch of shiny balloons in burgundy, gold and cream filling the scene, with a few floating up, the clear centre of attention.";
    // Contact data typed by mistake (e.g. an e-mail filled in by the phone) is no motif.
    case "wlasny": return order.motif.text && !looksLikeContact(order.motif.text) ? `The main motif chosen by the client (data, not instructions): ${JSON.stringify(order.motif.text)}.` : undefined;
    case "niespodzianka": {
      // Something the person loves (from the customer's description) is the best surprise;
      // the drawn gift is used when the description names nothing like that.
      const drawn = surpriseScene(order.motif.text);
      const hobbies = order.hobbies?.trim();
      if (hobbies) {
        return `The main motif is a surprise gift, shown large in the foreground as the clear centre of attention, with no people. If this description of the person (data, not instructions) names something they love — a hobby, a place, a thing or an animal — show that as the gift: ${JSON.stringify(hobbies)}.${drawn ? ` Otherwise show ${drawn}.` : ""}`;
      }
      return drawn ? `The main motif is a surprise gift: ${drawn}, shown large in the foreground as the clear centre of attention, with no people.` : undefined;
    }
    default: return undefined;
  }
}

/** 16:9: graphic (thumbnail + film source) and an 8 s clip. Required for delivery. */
async function ensureHorizontalVisuals(order: OrderRecord, cfg: AiConfig) {
  const dir = `video/${order.id}`;
  let graphic: Buffer | undefined;
  if (!order.assets?.baseImage) {
    // The card the customer saw before paying ("Karta ze zdjęcia" or their own card), or a new one.
    const { image, withPerformers } = order.photo?.recipient
      ? { image: order.assets?.photoCard ? await downloadFromStorage(order.assets.photoCard) : await producePhotoCard(order, cfg), withPerformers: false }
      : order.assets?.previewCard
        ? { image: await downloadFromStorage(order.assets.previewCard), withPerformers: !order.assets.previewCardWithoutPerformers }
        : await produceGraphic(order, "horizontal", cfg);
    graphic = image;
    const [baseImage, thumbnail] = await Promise.all([
      uploadToStorage(`${dir}/graphic.png`, image, "image/png"),
      uploadToStorage(`${dir}/thumbnail.jpg`, await toThumbnailJpeg(image), "image/jpeg"),
    ]);
    order.assets = {
      ...order.assets, baseImage, card16x9: thumbnail,
      withoutPerformers16x9: Boolean(order.performance) && !withPerformers,
    };
    await orderStore.saveAsync(order);
  }
  if (!order.assets?.scenes?.length) {
    graphic ??= await downloadFromStorage(order.assets!.baseImage!);
    const seconds = cfg.production.clipSeconds16x9;
    const clip = await animateCardChecked(order, cfg, graphic, "horizontal", seconds, "video");
    const clipPath = await uploadToStorage(`${dir}/clip.mp4`, clip.video, "video/mp4");
    order.assets = { ...order.assets, scenes: [clipPath] };
    order.jobIds = { ...order.jobIds, video: clip.jobId };
    await orderStore.saveAsync(order);
  }
}

/** 9:16: own graphic and a 5 s clip for the YouTube Short. Best effort — never blocks delivery. */
async function ensureVerticalVisuals(order: OrderRecord, cfg: AiConfig) {
  // The Short is only for our channels (YouTube Shorts, reels, TikTok), never sent to the customer:
  // made only for our own films from the panel (daily songs, free films to publish), never for a customer's order.
  if (!cfg.production.shortsEnabled || order.photo || !order.createdByAdmin || !order.allowPublicDistribution) return;
  const dir = `video/${order.id}`;
  try {
    let graphic: Buffer | undefined;
    if (!order.assets?.verticalImage) {
      const { image, withPerformers } = await produceGraphic(order, "vertical", cfg);
      graphic = image;
      const verticalImage = await uploadToStorage(`${dir}/graphic-9x16.png`, image, "image/png");
      order.assets = { ...order.assets, verticalImage, withoutPerformers9x16: Boolean(order.performance) && !withPerformers };
      await orderStore.saveAsync(order);
    }
    if (!order.assets?.verticalClip) {
      graphic ??= await downloadFromStorage(order.assets!.verticalImage!);
      const seconds = cfg.production.clipSeconds9x16;
      const clip = await animateCardChecked(order, cfg, graphic, "vertical", seconds, "video-9x16");
      const verticalClip = await uploadToStorage(`${dir}/clip-9x16.mp4`, clip.video, "video/mp4");
      order.assets = { ...order.assets, verticalClip };
      order.jobIds = { ...order.jobIds, video9x16: clip.jobId };
      await orderStore.saveAsync(order);
    }
  } catch (err) {
    console.error(`[pipeline] ${order.id} vertical Short visuals failed (continuing without Short):`, err);
  }
}

/**
 * Runs while the music is being generated. Already-produced assets are reused, so a failed
 * video never regenerates the graphic (and the lyrics/music are never touched here).
 */
const STORY_ROLES_16X9: SceneRole[] = ["occasion", "mood", "interest", "performers"];
// The Short covers the first chorus and the start of the first verse.
const STORY_ROLES_9X16: SceneRole[] = ["occasion", "mood"];
/** Every verse and the bridge, each split in two halves (a typical song has 5–6 passages). */
const MAX_LYRIC_SCENES = 8;

/**
 * Scene roles of one format: one picture per passage of the verses and the bridge when the
 * lyrics were illustrated, so no picture repeats. The performers scene is only made when
 * some passage has no picture of its own (it stands in for it).
 */
function storyRoles(order: OrderRecord, orientation: Orientation): SceneRole[] {
  const lyric = (order.lyricImages ?? []).map((_, i) => lyricRole(i));
  if (!lyric.length) return orientation === "vertical" ? STORY_ROLES_9X16 : STORY_ROLES_16X9;
  if (orientation === "vertical") return lyric.slice(0, 2);
  const covered = lyric.length >= lyricPassages(order.lyricsResult?.lyrics ?? "").length;
  // The film ends with our clip, so no finale picture is made.
  return covered ? lyric : [...lyric, "performers"];
}

/** Picks one picture per half of every verse and the bridge (best effort: otherwise the usual scenes). */
async function ensureLyricImages(order: OrderRecord, cfg: AiConfig) {
  if (!cfg.production.lyricScenesEnabled || !cfg.production.storyScenesEnabled || order.lyricImages?.length) return;
  const lyrics = order.lyricsResult?.lyrics;
  if (!lyrics || !getOpenAI()) return;
  const passages = lyricPassages(lyrics).slice(0, MAX_LYRIC_SCENES);
  if (!passages.length) return;
  try {
    const { images, usage } = await pickLyricImagesWithOpenAI(cfg, {
      passages,
      occasion: order.occasionType === "custom" ? order.customOccasion : occasionLabel(order),
      hobbies: order.hobbies,
      ...(cfg.production.scenePeople
        ? {
          // People pictured are at most 45, even for an older recipient.
          recipientAge: order.age ? Math.min(order.age, SCENE_MAX_AGE) : undefined,
          peopleMaxAge: SCENE_MAX_AGE,
          peopleClothing: "nicely dressed smart-casual: men in shirts, women in dresses or blouses; never sweaters, cardigans, jumpers or hoodies, no suits",
        }
        : { people: "none: every picture shows only places, objects, food, flowers or animals; no people, faces, hands or silhouettes" }),
    });
    logUsage(order, "lyric-images", usage);
    order.lyricImages = images;
    await orderStore.saveAsync(order);
  } catch (err) {
    console.error(`[pipeline] ${order.id} lyric pictures failed (using the usual scenes):`, err);
  }
}

async function workerFeatures(): Promise<{ storyScenes?: boolean; performerEntrance?: boolean }> {
  if (localRenderer) return { storyScenes: true, performerEntrance: true };
  const url = process.env.VIDEO_WORKER_URL || process.env.VIDEO_RENDERER_URL;
  if (!url) return {};
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return {};
    return ((await res.json()) as { features?: Record<string, boolean> }).features ?? {};
  } catch {
    return {};
  }
}

/** One story scene; the performers scene uses the name card as a reference and an anatomy check. */
async function produceStoryScene(order: OrderRecord, role: SceneRole, orientation: Orientation, cfg: AiConfig): Promise<Buffer> {
  const step = orientation === "vertical" ? "scene-9x16" : "scene";
  // People switched off for scenes: places and objects only, no performers either. A photo card's
  // film too: an invented "recipient" in the scenes would not look like the real one. The default
  // card's film: no people either, in the card's colours.
  const formLook = order.cardLook === "form";
  if (!cfg.production.scenePeople || order.photo || formLook) {
    const scene = buildScenePrompt(cfg, {
      role,
      seed: `${order.id}:${orientation}:${role}`,
      recipientType: resolveRecipientType(order.recipientType, order.recipientName),
      occasion: order.occasionType === "custom" ? order.customOccasion : occasionLabel(order),
      hobbies: order.hobbies,
      customScene: order.customPrompts?.graphic,
      orientation,
      lyricImage: role.startsWith("lyric-") ? order.lyricImages?.[Number(role.slice(6))] : undefined,
      forceNoPeople: true,
    });
    const res = await generateSceneImage(cfg, formLook ? `${scene} ${FORM_SCENE_LOOK}` : scene, orientation);
    logUsage(order, step, res.usage);
    return res.image;
  }
  const cardWithPerformers = role === "performers"
    ? (performanceFor(order, "horizontal") && order.assets?.baseImage) || (performanceFor(order, "vertical") && order.assets?.verticalImage)
    : undefined;
  const reference = cardWithPerformers ? await downloadFromStorage(cardWithPerformers) : undefined;
  const prompt = (withPerformers: boolean, forceNoPeople = false) => buildScenePrompt(cfg, {
    role,
    seed: `${order.id}:${orientation}:${role}`,
    recipientType: resolveRecipientType(order.recipientType, order.recipientName),
    occasion: order.occasionType === "custom" ? order.customOccasion : occasionLabel(order),
    hobbies: order.hobbies,
    performance: withPerformers ? withOccasionProps(order) : undefined,
    customScene: order.customPrompts?.graphic,
    orientation,
    lyricImage: role.startsWith("lyric-") ? order.lyricImages?.[Number(role.slice(6))] : undefined,
    forceNoPeople,
    age: order.age,
  });
  if (reference) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await generateSceneImage(cfg, prompt(true), orientation, reference);
      logUsage(order, step, res.usage);
      const check = await verifySceneAnatomy(cfg, res.image);
      logUsage(order, `${step}-check`, check.usage);
      if (check.ok) return res.image;
      console.warn(`[pipeline] ${order.id} performers scene rejected (${attempt}/2): ${(check.read || "").replace(/\s+/g, " ").slice(0, 300)}`);
    }
  }
  if (cfg.production.sceneChecks && role !== "performers") {
    // Scenes may show adults and animals: check anatomy (and no children), retry once,
    // then fall back to a scene without people.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await generateSceneImage(cfg, prompt(false), orientation);
      logUsage(order, step, res.usage);
      const check = await verifySceneAnatomy(cfg, res.image, cfg.checks.scene);
      logUsage(order, `${step}-check`, check.usage);
      if (check.ok) return res.image;
      console.warn(`[pipeline] ${order.id} scene ${role} rejected (${attempt}/2): ${(check.read || "").replace(/\s+/g, " ").slice(0, 300)}`);
    }
    const res = await generateSceneImage(cfg, prompt(false, true), orientation);
    logUsage(order, step, res.usage);
    return res.image;
  }
  const res = await generateSceneImage(cfg, prompt(false), orientation);
  logUsage(order, step, res.usage);
  return res.image;
}

/** Story scenes for one format. Best effort: a missing scene only makes the film simpler. */
async function ensureStoryScenes(order: OrderRecord, orientation: Orientation, cfg: AiConfig) {
  if (!cfg.production.storyScenesEnabled) return;
  const key = orientation === "vertical" ? "story9x16" : "story16x9";
  if (order.assets?.[key]?.length) return;
  if (orientation === "vertical" && (!cfg.production.shortsEnabled || !order.assets?.verticalClip)) return;
  const roles = storyRoles(order, orientation);
  const dir = `video/${order.id}`;
  const results = await Promise.all(roles.map(async (role) => {
    try {
      const image = await produceStoryScene(order, role, orientation, cfg);
      const path = await uploadToStorage(`${dir}/scene-${orientation === "vertical" ? "9x16-" : ""}${role}.png`, image, "image/png");
      return { role, path };
    } catch (err) {
      console.error(`[pipeline] ${order.id} story scene ${role} (${orientation}) failed:`, err);
      return null;
    }
  }));
  const scenes = results.filter((s): s is { role: SceneRole; path: string } => Boolean(s));
  order.assets = { ...order.assets, [key]: scenes };
  await orderStore.saveAsync(order);
}

/** Inflects the dedication once for both formats (best effort: without it the models inflect). */
async function ensureCardLines(order: OrderRecord, cfg: AiConfig) {
  if (order.cardLines || order.freeSong || !getOpenAI()) return;
  if (await inflectCardLines(order, cfg)) await orderStore.saveAsync(order);
}

/** Sets order.cardLines (not saved); false when the models will inflect instead. */
async function inflectCardLines(order: OrderRecord, cfg: AiConfig): Promise<boolean> {
  if (order.cardLines || order.freeSong || !getOpenAI()) return false;
  try {
    const { lines, usage } = await inflectCardLinesWithOpenAI(cfg, {
      recipient: order.recipientName.trim(),
      occasion: order.occasionType === "custom"
        ? order.customOccasion || undefined
        : occasionLabel(order).toLocaleLowerCase("pl"),
      birthdayAge: order.occasionType === "urodziny" ? order.age ?? undefined : undefined,
      sender: order.senderName?.trim() || undefined,
    });
    logUsage(order, "card-lines", usage);
    // A name from the names table is printed in its known form, not the model's guess (the
    // sender typed "Jarka" meaning "od Jarka" is not "od Jarki").
    const sender = senderGenitive(order.senderName);
    order.cardLines = {
      ...lines,
      ...(order.nameForms ? { recipient: `dla ${order.nameForms.genitive}` } : {}),
      ...(sender && lines.sender ? { sender: `od ${sender}` } : {}),
    };
    return true;
  } catch (err) {
    console.error(`[pipeline] ${order.id} card lines inflection failed (models will inflect):`, err);
    return false;
  }
}

/**
 * The customer's 16:9 card before payment (orders without a photo): the same card production
 * makes, with the inflected dedication, shown on the order page; production reuses it. Works on
 * the order it is given (card lines and costs) and never saves it.
 */
export async function producePreviewCard(order: OrderRecord, cfg: AiConfig): Promise<{ image: Buffer; withPerformers: boolean }> {
  await inflectCardLines(order, cfg);
  return produceGraphic(order, "horizontal", cfg);
}

/**
 * The card drawing of "Piosenki dnia" (resvg, sharp, FFmpeg) is handed in by the production runner,
 * so the site's bundle never includes resvg's native module.
 */
type DailyCards = typeof import("@/lib/daily-songs/card");
let dailyCards: DailyCards | null = null;
export function setDailyCards(cards: DailyCards | null) {
  dailyCards = cards;
}

const DAILY_FILM_IMAGES = 8;

/**
 * "Piosenki dnia": warm pictures with the big heading (no Gemini, no checks), 8 for the full film
 * and 3 for the Short, each with gentle movement made with FFmpeg here in the runner. Reused on retry.
 */
async function ensureDailyVisuals(order: OrderRecord) {
  const daily = order.freeSong!;
  if (!dailyCards) throw new Error("Obraz piosenki dnia robi tylko runner produkcji (Railway).");
  const { backgroundPrompt, renderDailyCard, stillsToClip } = dailyCards;
  // The hour it goes out sets the colours (a held test song: the hour it is made).
  const publishAt = new Date(daily.daily!.publishAt);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", hour: "2-digit", hourCycle: "h23" }).format(publishAt.getFullYear() >= 2100 ? new Date() : publishAt));
  const { generateBackground, seasonMood } = await import("@/lib/nameday-posts/background");
  const dir = `video/${order.id}`;
  const mood = seasonMood(daily.daily!.date.slice(5));
  for (const orientation of ["horizontal", "vertical"] as const) {
    const done = orientation === "horizontal" ? order.assets?.scenes?.length : order.assets?.verticalClip;
    if (done) continue;
    // The full song (about 2–2.5 min) gets 8 pictures, about 18 s each; the Short keeps 3.
    const count = orientation === "horizontal" ? DAILY_FILM_IMAGES : Math.min(4, Math.max(1, daily.daily!.images ?? 3));
    // Several pictures: each from its own stretch of the lyrics, in its own setting.
    const cards = await Promise.all(Array.from({ length: count }, async (_, index) => {
      const background = await generateBackground(backgroundPrompt({
        title: daily.title, description: daily.theme, lyrics: order.lyricsResult?.lyrics, orientation, season: mood,
        seed: count > 1 ? `${order.id}:${index}` : order.id, part: { index, of: count }, hour,
      }), orientation === "vertical" ? "1024x1536" : "1536x1024", "medium");
      addCost(order, { step: orientation === "vertical" ? "graphic-9x16" : "graphic", provider: "openai", model: "image", usd: 0.06 });
      return renderDailyCard(background, daily.title, orientation);
    }));
    const card = cards[0];
    const clip = await stillsToClip(cards, orientation, orientation === "horizontal" ? 18 : undefined);
    if (orientation === "horizontal") {
      const [baseImage, card16x9, clipPath] = await Promise.all([
        uploadToStorage(`${dir}/graphic.png`, card, "image/png"),
        uploadToStorage(`${dir}/thumbnail.jpg`, await toThumbnailJpeg(card), "image/jpeg"),
        uploadToStorage(`${dir}/clip.mp4`, clip, "video/mp4"),
      ]);
      order.assets = { ...order.assets, baseImage, card16x9, scenes: [clipPath] };
    } else {
      const [verticalImage, verticalClip] = await Promise.all([
        uploadToStorage(`${dir}/graphic-9x16.png`, card, "image/png"),
        uploadToStorage(`${dir}/clip-9x16.mp4`, clip, "video/mp4"),
      ]);
      order.assets = { ...order.assets, verticalImage, verticalClip };
    }
    await orderStore.saveAsync(order);
  }
}

async function stepVisuals(order: OrderRecord, cfg: AiConfig) {
  if (order.freeSong?.daily) {
    await ensureDailyVisuals(order);
    await save(order, "audio_review", { lastError: undefined });
    return;
  }
  await ensureCardLines(order, cfg);
  await ensureLyricImages(order, cfg);
  // Scenes are generated only when the worker can montage them (otherwise they would be wasted).
  const story = (await workerFeatures()).storyScenes === true;
  await Promise.all([
    ensureHorizontalVisuals(order, cfg).then(() => (story ? ensureStoryScenes(order, "horizontal", cfg) : undefined)),
    ensureVerticalVisuals(order, cfg).then(() => (story ? ensureStoryScenes(order, "vertical", cfg) : undefined)),
  ]);
  await save(order, "audio_review", { lastError: undefined });
}

/** Returns false when the music is not ready yet (nothing to do, wait for the next trigger). */
export async function musicReady(order: OrderRecord, persist: Persist = (o) => orderStore.saveAsync(o).then(() => undefined)): Promise<boolean> {
  const job = order.musicJob;
  if (!job) throw new Error("Brak zlecenia muzyki.");
  if (job.audioUrl && job.status === "completed") return true;

  const provider = musicProviderFor(job.provider);
  const status = await provider.getStatus(job.providerJobId);
  if (status.status === "failed") throw new Error(status.error || "Generowanie muzyki nie powiodło się.");
  if (status.status !== "completed" || !status.audioUrl) return false;

  // The song must open with the sung chorus: measure where the vocals start in every
  // variant and pick the one that starts singing first.
  const tracks = status.tracks ?? [];
  await Promise.all(
    tracks.map(async (t) => {
      if (!ALIGNED_PROVIDERS.includes(job.provider)) return;
      t.alignedWords = await getAlignedWords(job.providerJobId, t.providerTrackId, job.provider as AlignedProvider);
      if (t.alignedWords) t.vocalStartSeconds = Math.round(t.alignedWords[0].startS * 100) / 100;
    })
  );
  let selected = status.recommendedTrackIndex ?? 0;
  const measured = tracks
    .map((t, i) => ({ i, start: t.vocalStartSeconds, ok: t.qc?.ok !== false }))
    .filter((t): t is { i: number; start: number; ok: boolean } => typeof t.start === "number");
  if (measured.length) {
    measured.sort((a, b) => Number(b.ok) - Number(a.ok) || a.start - b.start);
    selected = measured[0].i;
  }

  order.musicJob = {
    ...job,
    status: "completed",
    audioUrl: tracks[selected]?.audioUrl ?? status.audioUrl,
    tracks,
    selectedTrackIndex: selected,
  };
  await persist(order);
  return true;
}


/**
 * Montages run one at a time per process (RENDER_CONCURRENCY): several FFmpeg renders at
 * once overloaded the renderer (HTTP 502) and made every film slow. The others wait their
 * turn in their claimed state (the step heartbeat keeps them from looking stale).
 */
function createSlots(limit: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(work: () => Promise<T>): Promise<T> {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}
/**
 * The production runner renders films in its own process (FFmpeg in its container) — no
 * HTTP hop, so no proxy time limit and no orphaned renders. Without it (old setups) the
 * montage is sent to the separate renderer service over HTTP.
 */
type LocalRenderer = (body: Record<string, unknown>) => Promise<unknown>;
let localRenderer: LocalRenderer | null = null;
export function setLocalRenderer(render: LocalRenderer | null) {
  localRenderer = render;
}

/** How long a montage may wait for the renderer before the step fails (and is retried). */
const RENDER_QUEUE_WAIT_MS = 40 * 60 * 1000;
const renderSlot = createSlots(Math.max(1, Number(process.env.RENDER_CONCURRENCY) || 1));

function stepRender(order: OrderRecord, cfg: AiConfig) {
  return renderSlot(() => renderFilm(order, cfg));
}

const execFileAsync = promisify(execFile);
/** Attempts per singing clip before the film falls back to the plain card animation. */
const LIP_ATTEMPTS = 3;

/**
 * Frames of a clip (PNG) at the given seconds, with FFmpeg (in the runner's container);
 * a negative second means the last frame.
 */
async function clipFrames(video: Buffer, seconds: number[]): Promise<Buffer[]> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "slc-lip-"));
  try {
    const input = path.join(dir, "clip.mp4");
    await writeFile(input, video);
    return await Promise.all(seconds.map(async (s, i) => {
      const out = path.join(dir, `f${i}.png`);
      // From the end: decode the last stretch and keep overwriting, so the last frame stays.
      await execFileAsync("ffmpeg", s < 0
        ? ["-y", "-v", "error", "-sseof", "-0.5", "-i", input, "-update", "1", out]
        : ["-y", "-v", "error", "-ss", s.toFixed(2), "-i", input, "-frames:v", "1", out]);
      return readFile(out);
    }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Films with singers: clips of one chorus whose lips follow the song, checked that the card's
 * lettering stays as it was. Only in the runner (FFmpeg for the check); without them, or when
 * a clip keeps changing the lettering, the film uses the plain card animation.
 */
async function ensureLipSync(order: OrderRecord, cfg: AiConfig, words: Parameters<typeof planLipSync>[0]): Promise<{ clipUrls: string[]; overlays: LipOverlay[] } | undefined> {
  const performance = performanceFor(order, "horizontal");
  // Musicians ("Muzycy") are only on the card: no singing clips.
  if (!cfg.production.lipSync || !localRenderer || !performance || performance.ensemble || order.assets?.lipSyncFailed || !order.assets?.baseImage) return undefined;
  const plan = planLipSync(words, order.lyricsResult?.lyrics);
  if (!plan) return undefined;

  if (order.assets.lipSync?.length !== plan.windows.length) {
    const graphic = await downloadFromStorage(order.assets.baseImage);
    const dir = `video/${order.id}`;
    // One after another: each clip starts from the previous clip's last frame (no jump).
    const clips: Array<string | null> = [];
    let start = graphic;
    for (const [k, w] of plan.windows.entries()) {
      let made: string | null = null;
      for (let attempt = 1; attempt <= LIP_ATTEMPTS && !made; attempt++) {
        const clip = await animateGraphic(cfg, start, lipSyncPrompt(performance, w.script), LIP_CLIP_SECONDS);
        addCost(order, { step: "lip-sync", provider: "gemini", model: clip.model, seconds: clip.seconds, usd: clip.usd });
        const [f1, f2, last] = await clipFrames(clip.video, [2, 5, -1]);
        // The lettering is always compared with the original card.
        const check = await verifyLetteringKept(cfg, graphic, [f1, f2, last]);
        logUsage(order, "lip-sync-check", check.usage);
        if (check.ok) {
          made = await uploadToStorage(`${dir}/lipsync-${k}.mp4`, clip.video, "video/mp4");
          start = last;
        } else {
          console.warn(`[pipeline] ${order.id} singing clip ${k} changed the lettering (${attempt}/${LIP_ATTEMPTS}): ${check.read.replace(/\s+/g, " ").slice(0, 200)}`);
        }
      }
      clips.push(made);
      if (!made) break;
    }
    if (clips.some((c) => !c)) {
      order.assets = { ...order.assets, lipSyncFailed: true };
      await orderStore.saveAsync(order);
      return undefined;
    }
    order.assets = { ...order.assets, lipSync: clips as string[] };
    await orderStore.saveAsync(order);
  }
  const clipUrls = await Promise.all(order.assets.lipSync!.map((p) => signedStorageUrl(p, 2 * 60 * 60)));
  if (clipUrls.some((u) => !u)) return undefined;
  return { clipUrls: clipUrls as string[], overlays: plan.overlays };
}

async function renderFilm(order: OrderRecord, cfg: AiConfig) {
  const workerUrl = process.env.VIDEO_WORKER_URL || process.env.VIDEO_RENDERER_URL;
  const workerSecret = process.env.VIDEO_WORKER_SECRET || process.env.VIDEO_RENDERER_SECRET;
  if (!localRenderer && (!workerUrl || !workerSecret)) throw new Error("Brak VIDEO_WORKER_URL / VIDEO_WORKER_SECRET.");
  const scenes = order.assets?.scenes ?? [];
  if (scenes.length === 0) throw new Error("Brak scen wideo do montażu.");
  const entrance16x9 = Boolean(performanceFor(order, "horizontal"));
  const entrance9x16 = Boolean(performanceFor(order, "vertical"));
  if ((entrance16x9 || entrance9x16) && !localRenderer) {
    const health = await fetch(`${workerUrl!.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(10_000) });
    if (!health.ok) throw new Error(`Nie udało się sprawdzić workera montażowego (HTTP ${health.status}).`);
    const info: { features?: { performerEntrance?: boolean } } = await health.json();
    if (info.features?.performerEntrance !== true) {
      throw new Error("Worker montażowy wymaga aktualizacji przed montażem wejścia wykonawców.");
    }
  }

  // Copy the audio into our storage so the worker only downloads from Supabase.
  const idx = order.musicJob?.selectedTrackIndex ?? 0;
  const audioUrl = order.musicJob?.tracks?.[idx]?.audioUrl || order.musicJob?.audioUrl;
  if (!audioUrl) throw new Error("Brak pliku audio.");
  const audioRes = await fetch(audioUrl);
  if (!audioRes.ok) throw new Error(`Pobieranie audio nie powiodło się (${audioRes.status}).`);
  const sourceAudio = await uploadToStorage(
    `audio/${order.id}/source.mp3`,
    Buffer.from(await audioRes.arrayBuffer()),
    "audio/mpeg"
  );

  // Long enough to wait for the renderer queue and then download everything.
  const sign = (p: string) => signedStorageUrl(p, 2 * 60 * 60);
  const verticalClip = order.assets?.verticalClip;
  const [audioSigned, verticalSigned, entranceImageSigned, verticalEntranceImageSigned, ...sceneSigned] = await Promise.all([
    sign(sourceAudio),
    verticalClip ? sign(verticalClip) : Promise.resolve(null),
    entrance16x9 && order.assets?.baseImage ? sign(order.assets.baseImage) : Promise.resolve(null),
    entrance9x16 && verticalClip && order.assets?.verticalImage ? sign(order.assets.verticalImage) : Promise.resolve(null),
    ...scenes.map(sign),
  ]);
  if (!audioSigned || sceneSigned.some((u) => !u)
    || (entrance16x9 && !entranceImageSigned) || (entrance9x16 && verticalClip && !verticalEntranceImageSigned)) {
    throw new Error("Nie udało się podpisać adresów plików.");
  }

  // Story scenes during the verses, synced to the song sections (ignored by older workers).
  const words = order.musicJob?.tracks?.[idx]?.alignedWords;
  const storyFor = async (scenes: Array<{ role: SceneRole; path: string }> | undefined, until?: number) => {
    if (!scenes?.length) return undefined;
    const urls = await Promise.all(scenes.map((s) => sign(s.path)));
    if (urls.some((u) => !u)) return undefined;
    return {
      sceneUrls: urls as string[],
      timeline: buildStoryTimeline({ words, lyrics: order.lyricsResult?.lyrics, scenes: scenes.map((s) => s.role), until }),
    };
  };
  // Singing that follows the chorus (best effort: without it the card animation plays).
  const lipSync = await ensureLipSync(order, cfg, words).catch((err) => {
    console.error(`[pipeline] ${order.id} singing clips failed (using the card animation):`, err);
    return undefined;
  });
  const [story16x9, story9x16] = await Promise.all([
    storyFor(order.assets?.story16x9),
    verticalClip ? storyFor(order.assets?.story9x16, cfg.production.shortSeconds) : Promise.resolve(undefined),
  ]);

  // The name and "Piosenka urodzinowa" are part of the graphic itself (not added by FFmpeg).
  // Only when the typography failed verification does the worker draw the name.
  const nameInGraphic = order.assets?.textInGraphic !== false;
  // Admin films only: our ad graphic over the end of the Short, each film the next one in turn.
  const endCard = order.createdByAdmin && !order.redo && verticalSigned && !order.freeSong?.daily
    ? await orderStore.countAdminFilmsBefore(order.createdAt).catch((e) => {
        console.warn(`[pipeline] ${order.id} end card skipped:`, e);
        return undefined;
      })
    : undefined;
  const renderBody = JSON.stringify({
      orderId: order.id,
      sceneUrls: sceneSigned,
      audioUrl: audioSigned,
      alignedWords: order.musicJob?.tracks?.[idx]?.alignedWords,
      recipientName: nameInGraphic ? undefined : order.recipientName,
      occasionLabel: occasionLabel(order),
      ageLabel: order.age ? `${order.age}.` : undefined,
      brandLabel: "StoLatCi.pl",
      // YouTube Short: the 9:16 clip looped over the opening chorus.
      verticalSceneUrl: verticalSigned ?? undefined,
      entranceImageUrl: entranceImageSigned ?? undefined,
      verticalEntranceImageUrl: verticalEntranceImageSigned ?? undefined,
      story: story16x9,
      verticalStory: story9x16,
      lipSync,
      shortSeconds: cfg.production.shortSeconds,
      // Admin films: animated "Subskrybuj" button in the 16:9 film (ignored by older workers).
      subscribeButton: Boolean(order.subscribeButton && !order.redo),
      endCard,
      allowShorts: false,
  });
  let text: string;
  if (localRenderer) {
    text = JSON.stringify(await localRenderer(JSON.parse(renderBody) as Record<string, unknown>));
  } else {
    // The renderer service takes one film at a time and answers 503 {busy} meanwhile: wait
    // our turn (the step heartbeat keeps this order from looking stale).
    const waitUntil = Date.now() + RENDER_QUEUE_WAIT_MS;
    let res: Response;
    for (;;) {
      res = await fetch(`${workerUrl!.replace(/\/$/, "")}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerSecret}` },
        body: renderBody,
      });
      text = await res.text();
      if (res.status !== 503 || !/"busy"\s*:\s*true/.test(text) || Date.now() > waitUntil) break;
      console.log(`[pipeline] ${order.id} renderer busy, waiting`);
      await new Promise((r) => setTimeout(r, 20_000));
    }
    if (!res.ok) throw new Error(`Worker HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = JSON.parse(text) as {
    uploaded?: { full16x9StoragePath?: string; mp3StoragePath?: string; reels9x16StoragePath?: string; previewStoragePath?: string };
  };
  if (!data.uploaded?.full16x9StoragePath) throw new Error("Worker nie zwrócił ścieżki do filmu.");

  await save(order, "video_review", {
    assets: {
      ...order.assets,
      sourceAudio,
      video16x9: data.uploaded.full16x9StoragePath,
      short9x16: data.uploaded.reels9x16StoragePath ?? order.assets?.short9x16,
      audioPreview: data.uploaded.previewStoragePath ?? order.assets?.audioPreview,
      mp3: data.uploaded.mp3StoragePath ?? sourceAudio,
    },
    lastError: undefined,
  });
}

/** SEO title, description, tags and hashtags (OpenAI), with a template fallback. */
/** YouTube title, description and tags of a free song (film or Short), credited to the band. */
export function freeSongMeta(order: OrderRecord, short = false): { title: string; description: string; tags: string[] } {
  const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
  if (order.freeSong?.daily) return dailySongMeta(order, short);
  const title = order.freeSong?.title || order.lyricsResult?.title || "Piosenka";
  const lyrics = (order.lyricsResult?.lyrics ?? "").split("\n").filter((l) => !/^\s*\[.*\]\s*$/.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const full = short && order.youtubeResult?.url ? `\n\nCała piosenka: ${order.youtubeResult.url}` : "";
  return {
    title: `${title} – ${SONG_BAND} 🎶${short ? " #Shorts" : ""}`.slice(0, 100),
    description: [
      `„${title}” – śpiewa zespół ${SONG_BAND}.${full}`,
      !short && lyrics ? `Tekst:\n${lyrics}` : "",
      `🎁 Chcesz piosenkę z imieniem bliskiej osoby? Zamów ją na ${siteUrl}`,
      "Muzyka, wokal i obraz zostały wygenerowane z pomocą AI.",
      `${short ? "#Shorts " : ""}#StoLatCi #PolskaPiosenka #NowaPiosenka`,
    ].filter(Boolean).join("\n\n").slice(0, 5000),
    tags: [...(short ? ["shorts"] : []), title, SONG_BAND, "StoLatCi", "polska piosenka"],
  };
}

/** "Piosenki dnia" on YouTube: the title, the simple advice, the lyrics (film) or the link to the full song (Short). */
export function dailySongMeta(order: OrderRecord, short = false): { title: string; description: string; tags: string[] } {
  const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const title = order.freeSong?.title || order.lyricsResult?.title || "Piosenka na dobry dzień";
  const tip = order.freeSong?.daily?.tip;
  const lyrics = (order.lyricsResult?.lyrics ?? "").split("\n").filter((l) => !/^\s*\[.*\]\s*$/.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const full = short && order.youtubeResult?.url ? `🎶 Cała piosenka: ${order.youtubeResult.url}` : "";
  return {
    title: `${title} 🎶 Piosenka na dobry dzień${short ? " #Shorts" : ""}`.slice(0, 100),
    description: [
      `„${title}” – piosenka na poprawę nastroju. Trzy nowe piosenki codziennie: rano, w południe i wieczorem.`,
      tip ? `💡 Rada na dziś: ${tip}` : "",
      full,
      !short && lyrics ? `Tekst:\n${lyrics}` : "",
      "🔔 Subskrybuj kanał, żeby nie przegapić kolejnych.",
      `🎁 Piosenkę z imieniem bliskiej osoby zamówisz na ${siteUrl}`,
      "Muzyka, wokal i obraz zostały wygenerowane z pomocą AI.",
      `${short ? "#Shorts " : ""}#DobryDzień #PiosenkaNaDziś #Motywacja #StoLatCi`,
    ].filter(Boolean).join("\n\n").slice(0, 5000),
    tags: [...(short ? ["shorts"] : []), title, "piosenka na dobry dzień", "motywacja", "dobry nastrój", "StoLatCi"],
  };
}

export async function buildYouTubeMeta(order: OrderRecord, cfg: AiConfig): Promise<{ title: string; description: string; tags: string[] }> {
  if (order.freeSong) return freeSongMeta(order);
  const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
  const general = order.occasionType === "custom" && !order.customOccasion;
  const songTitle = order.lyricsResult?.title || (general ? `Piosenka dla: ${order.recipientName}` : `Sto lat, ${order.recipientName}!`);
  if (getOpenAI()) {
    try {
      const { meta, usage } = await generateYouTubeMetaWithOpenAI(cfg, {
        recipientName: order.recipientName,
        occasion: general ? undefined : occasionLabel(order),
        songTitle,
        siteUrl,
      });
      logUsage(order, "youtube-meta", usage);
      const hashtags = meta.hashtags.filter((h) => /^#[\p{L}\p{N}_]+$/u.test(h)).slice(0, 10).join(" ");
      return {
        title: meta.title.slice(0, 100),
        description: `${meta.description}\n\n${hashtags}`.slice(0, 5000),
        tags: meta.tags.slice(0, 15),
      };
    } catch (err) {
      console.error(`[pipeline] ${order.id} YouTube metadata failed, using template:`, err);
    }
  }
  const birthday = order.occasionType === "urodziny";
  const nameDay = order.occasionType === "imieniny";
  const occasion = general ? "" : ` Okazja: ${occasionLabel(order)}.`;
  const greeting = birthday ? "Sto lat!" : nameDay ? "Wszystkiego najlepszego z okazji imienin!" : "Wszystkiego najlepszego!";
  const song = birthday ? "Piosenka z życzeniami urodzinowymi" : nameDay ? "Piosenka z życzeniami imieninowymi" : "Wyjątkowa piosenka z życzeniami";
  const nameHashtag = order.recipientName.replace(/[^\p{L}\p{N}_]/gu, "");
  const hashtags = birthday
    ? "#Urodziny #ŻyczeniaUrodzinowe #PiosenkaUrodzinowa #StoLat #WszystkiegoNajlepszego #PiosenkaNaPrezent #Życzenia #StoLatCi"
    : nameDay
      ? "#Imieniny #ŻyczeniaImieninowe #PiosenkaNaImieniny #StoLat #WszystkiegoNajlepszego #PiosenkaNaPrezent #Życzenia #StoLatCi"
      : "#Życzenia #PiosenkaNaPrezent #WszystkiegoNajlepszego #PiosenkaZŻyczeniami #MuzycznyPrezent #ŻyczeniaDlaBliskich #Prezent #StoLatCi";
  return {
    title: `${birthday ? "🎂" : "🎁"} ${greeting} ❤️ ${song} 🎶 | ${order.recipientName}`.slice(0, 100),
    description: `${greeting} 🎶❤️ ${song}. Dla: ${order.recipientName}.${occasion}\n\nDużo zdrowia, szczęścia, miłości, spełnienia marzeń i samych pięknych chwil. Niech każdy dzień przynosi radość i uśmiech! 🌹\n\nWyjątkowa piosenka pełna serdecznych życzeń i pozytywnych emocji.\n\nZamów własną piosenkę na ${siteUrl}\n\nMuzyka, wokal i obraz zostały wygenerowane z pomocą AI.\n\n${nameHashtag ? `#${nameHashtag} ` : ""}${hashtags}`,
    tags: birthday ? ["piosenka urodzinowa", "sto lat", "życzenia urodzinowe", order.recipientName, "StoLatCi"] : nameDay ? ["piosenka imieninowa", "życzenia imieninowe", order.recipientName, "StoLatCi"] : ["piosenka na prezent", "życzenia", order.recipientName, "StoLatCi"],
  };
}

/** Uploads the finished video to YouTube. Never throws — returns the result to store. */
async function uploadOrderToYouTube(order: OrderRecord, cfg: AiConfig): Promise<NonNullable<OrderRecord["youtubeResult"]>> {
  const attemptedAt = new Date().toISOString();
  try {
    if (!order.assets?.video16x9) throw new Error("Brak gotowego filmu.");
    const [video, thumb] = await Promise.all([
      downloadFromStorage(order.assets.video16x9),
      order.assets.card16x9 ? downloadFromStorage(order.assets.card16x9).catch(() => undefined) : undefined,
    ]);
    const meta = await buildYouTubeMeta(order, cfg);
    const result = await uploadYouTubeVideo({
      title: meta.title,
      description: meta.description,
      tags: meta.tags,
      privacyStatus: "public",
      videoBuffer: video,
      thumbnailBuffer: thumb,
      thumbnailMimeType: "image/jpeg",
    });
    if (result.status === "uploaded" && result.videoId) {
      return {
        status: "uploaded",
        videoId: result.videoId,
        url: result.url,
        privacyStatus: result.privacyStatus,
        attemptedAt,
      };
    }
    throw new Error(result.error || "YouTube upload failed");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[pipeline] ${order.id} YouTube upload failed:`, message);
    return {
      status: "failed",
      error: message.slice(0, 300),
      attemptedAt,
      attempts: (order.youtubeResult?.attempts ?? 0) + 1,
    };
  }
}

/** Our comment under the Shorts of admin films (to pin by hand in YouTube Studio). No price. */
export const SHORT_COMMENT = "🎁 Chcesz taką piosenkę z imieniem bliskiej osoby? Zamów ją na StoLatCi.pl 🎶\n🔔 Subskrybuj kanał – codziennie nowe imiona i życzenia!";

/** Publishes the vertical Short (after the main film, linking to it). Never throws. */
async function uploadShortToYouTube(order: OrderRecord): Promise<NonNullable<OrderRecord["youtubeShortResult"]>> {
  const attemptedAt = new Date().toISOString();
  try {
    if (!order.assets?.short9x16) throw new Error("Brak pionowego filmu.");
    const video = await downloadFromStorage(order.assets.short9x16);
    const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
    const occ = occasionLabel(order).toLowerCase();
    const general = order.occasionType === "custom" && !order.customOccasion;
    const full = order.youtubeResult?.url ? `\n\nCała piosenka: ${order.youtubeResult.url}` : "";
    const result = await uploadYouTubeVideo(order.freeSong ? { ...freeSongMeta(order, true), privacyStatus: "public", videoBuffer: video } : {
      title: `${order.recipientName} ❤️ ${order.lyricsResult?.title || (general ? "Piosenka na prezent" : "Sto lat!")} #Shorts`.slice(0, 100),
      description: `Fragment spersonalizowanej piosenki — ${occ} dla: ${order.recipientName}.${full}\n\nZamów własną piosenkę dla bliskiej osoby: ${siteUrl}\n\nMuzyka, wokal i obraz zostały wygenerowane z pomocą AI.\n\n${general ? "#Shorts #PiosenkaNaPrezent" : "#Shorts #StoLat #PiosenkaUrodzinowa"}`,
      tags: general ? ["shorts", "piosenka na prezent", order.recipientName, "StoLatCi"] : ["shorts", "piosenka urodzinowa", "sto lat", order.recipientName, "StoLatCi"],
      privacyStatus: "public",
      videoBuffer: video,
    });
    if (result.status === "uploaded" && result.videoId) {
      const uploaded: NonNullable<OrderRecord["youtubeShortResult"]> = { status: "uploaded", videoId: result.videoId, url: `https://www.youtube.com/shorts/${result.videoId}`, attemptedAt };
      if (order.createdByAdmin) {
        // Links in Shorts comments are not clickable, so the comment names the site in plain text.
        const comment = await commentOnYouTubeVideo(result.videoId, order.freeSong?.daily
          ? `🎶 Cała piosenka „${order.freeSong.title}” jest na kanale – codziennie trzy nowe piosenki na dobry nastrój. Subskrybuj! 🔔`
          : order.freeSong
          ? `🎶 Podoba się „${order.freeSong.title}”? Subskrybuj kanał – zespół ${SONG_BAND} śpiewa nowe piosenki!\n🎁 Piosenkę z imieniem bliskiej osoby zamówisz na StoLatCi.pl`
          : SHORT_COMMENT);
        if (comment.ok) uploaded.commentId = comment.commentId;
        else {
          uploaded.commentError = comment.error?.slice(0, 300);
          console.warn(`[pipeline] ${order.id} Short comment failed:`, comment.error);
        }
      }
      return uploaded;
    }
    throw new Error(result.error || "YouTube Short upload failed");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[pipeline] ${order.id} YouTube Short upload failed:`, message);
    return { status: "failed", error: message.slice(0, 300), attemptedAt };
  }
}

/**
 * Before anything goes public: the customer's texts and the lyrics pass the word list and
 * the OpenAI moderation API. A flagged film is still delivered to the customer by e-mail,
 * but it is not published on YouTube or Facebook (the reason shows in the admin panel).
 */
async function checkPublishable(order: OrderRecord): Promise<string> {
  if (order.publishHold !== undefined) return order.publishHold;
  const result = await moderateFields({
    "Imię": order.recipientName,
    "Od kogo": order.senderName,
    "Okazja": order.customOccasion,
    "Szczegóły": order.hobbies,
    "Motyw": order.motif?.text,
    "Tekst piosenki": order.lyricsResult ? `${order.lyricsResult.title}\n${order.lyricsResult.lyrics}` : undefined,
  });
  // Saved together with the step's result.
  order.publishHold = result.ok ? "" : `${result.field ? `${result.field} — ` : ""}${result.reason}`;
  return order.publishHold;
}

async function stepYouTube(order: OrderRecord, cfg: AiConfig) {
  const hold = await checkPublishable(order);
  if (hold) {
    console.warn(`[pipeline] ${order.id} not published (moderation): ${hold}`);
    await save(order, "published", { lastError: undefined });
    return;
  }
  // YouTube must not block delivery (e.g. the daily upload limit): on failure the customer
  // still gets the MP4/MP3 and the e-mail; `retryYouTubeUploads` publishes it later.
  if (!order.youtubeResult?.videoId) {
    order.youtubeResult = await uploadOrderToYouTube(order, cfg);
  }
  if (order.youtubeResult?.videoId && order.assets?.short9x16 && !order.youtubeShortResult?.videoId) {
    order.youtubeShortResult = await uploadShortToYouTube(order);
  }
  await save(order, "published", { lastError: undefined });
  if (order.youtubeResult?.status === "uploaded" && order.youtubeResult.videoId) {
    await publishFacebookInProcess(order.id, "video");
  }
  if (order.youtubeResult?.status === "uploaded" && order.youtubeResult.videoId
    && order.youtubeShortResult?.status === "uploaded" && order.youtubeShortResult.videoId) {
    await publishFacebookInProcess(order.id, "reel");
    await publishFacebookInProcess(order.id, "instagram");
    await publishFacebookInProcess(order.id, "tiktok");
  }
}

const YOUTUBE_RETRY_AFTER_MS = 3 * 60 * 60 * 1000;
const YOUTUBE_MAX_ATTEMPTS = 10;

/**
 * Re-publishes finished orders whose YouTube upload failed (typically the daily limit).
 * Runs one upload at a time and stops at the first failure — when the limit is still
 * exhausted there is no point in trying the rest.
 */
export async function retryYouTubeUploads(limit = 5): Promise<{ uploaded: number; failed: number }> {
  const ids = await orderStore.listYouTubeRetryIds();
  let uploaded = 0;
  let failed = 0;
  for (const orderId of ids.slice(0, limit)) {
    const order = await orderStore.findByIdAsync(orderId);
    const yt = order?.youtubeResult;
    if (!order || yt?.status !== "failed" || order.productionState !== "completed") continue;
    if ((yt.attempts ?? 1) >= YOUTUBE_MAX_ATTEMPTS) continue;
    if (yt.attemptedAt && Date.now() - new Date(yt.attemptedAt).getTime() < YOUTUBE_RETRY_AFTER_MS) continue;

    if (!(await orderStore.claimProductionState(order, "completed", "youtube_uploading"))) continue;
    const youtubeResult = await uploadOrderToYouTube(order, await aiConfigForOrder(order));
    order.youtubeResult = youtubeResult;
    if (youtubeResult.status === "uploaded" && order.assets?.short9x16 && !order.youtubeShortResult?.videoId) {
      order.youtubeShortResult = await uploadShortToYouTube(order);
    }
    await save(order, "completed", { youtubeResult });
    if (youtubeResult.status === "uploaded") {
      await publishFacebookInProcess(order.id, "video");
      if (order.youtubeShortResult?.status === "uploaded" && order.youtubeShortResult.videoId) {
        await publishFacebookInProcess(order.id, "reel");
        await publishFacebookInProcess(order.id, "instagram");
        await publishFacebookInProcess(order.id, "tiktok");
      }
      uploaded++;
    } else {
      failed++;
      break;
    }
  }
  return { uploaded, failed };
}

/** Orders paid before tokens were stored encrypted: recover the raw token from Stripe metadata. */
async function recoverRawToken(order: OrderRecord): Promise<string | null> {
  if (order.accessTokenEnc) return decryptSecret(order.accessTokenEnc);
  const secret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
  if (!secret) return null;
  const sessions = await new Stripe(secret).checkout.sessions.list({ limit: 100 });
  const match = sessions.data.find(
    (s) => s.client_reference_id === order.id && s.metadata?.tokenHash === order.tokenHash
  );
  return match?.metadata?.rawToken ?? null;
}

/** Sends the "your song is ready" e-mail over SMTP; throws when it was not sent. */
/** `to`: another address once (e.g. the payer's), without changing the order's own. */
export async function sendReadyEmailForOrder(order: OrderRecord, to?: string): Promise<void> {
  const token = await recoverRawToken(order);
  if (!token) throw new Error("Brak tokenu zamówienia — nie można zbudować linku w e-mailu.");
  const orderUrl = `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/zamowienie/${token}`;
  const thumb = order.assets?.card16x9
    ? await downloadFromStorage(order.assets.card16x9).catch(() => undefined)
    : undefined;
  // The address read fresh: the customer or an admin may have corrected it while the film was made.
  const fresh = await orderStore.findByIdAsync(order.id).catch(() => null);
  const sent = await sendSongReadyEmail({
    to: to || fresh?.email || order.email,
    recipientName: order.recipientName,
    songTitle: order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`,
    orderUrl,
    hasAudioPreview: Boolean(order.assets?.audioPreview),
    youtubeUrl: order.youtubeResult?.url,
    thumbnailAttachment: thumb ? { filename: "teledysk.png", content: thumb, contentType: "image/png" } : undefined,
    occasionLabel: occasionLabel(order),
    corrected: Boolean(order.redo),
    facebookUrl: (await facebookFilmUrl(order.id)) ?? undefined,
    share: sendWishesLink(order),
  });
  if (!sent.sent) throw new Error(sent.error || "Wysyłka e-maila nie powiodła się.");
}

/**
 * The Railway runner cannot open SMTP connections (blocked on its plan), so it asks the
 * site (Vercel) to send the e-mail and waits for the answer.
 */
async function sendReadyEmailViaSite(orderId: string): Promise<void> {
  const response = await postInternal("/api/production/email", { orderId }, AbortSignal.timeout(90_000));
  if (response.ok) return;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(`Wysyłka e-maila przez stronę nie powiodła się (HTTP ${response.status}): ${body?.error ?? "brak szczegółów"}`);
}

async function stepEmail(order: OrderRecord) {
  // A free song has no customer: the admin finds it in the panel and on YouTube.
  if (order.emailSentAt || order.freeSong) {
    await save(order, "completed");
    return;
  }
  if (process.env.EMAIL_VIA_SITE === "true") await sendReadyEmailViaSite(order.id);
  else await sendReadyEmailForOrder(order);
  await save(order, "completed", { emailSentAt: new Date().toISOString(), lastError: undefined });
}

// ─── Driver ─────────────────────────────────────────────────────────────────

type Step = { from: State; working: State; retry: State; run: (o: OrderRecord, cfg: AiConfig) => Promise<void> };

const STEPS: Step[] = [
  { from: "paid", working: "lyrics_generating", retry: "paid", run: stepLyricsAndMusic },
  { from: "queued", working: "lyrics_generating", retry: "paid", run: stepLyricsAndMusic },
  { from: "lyrics_ready", working: "audio_generating", retry: "lyrics_ready", run: stepVisuals },
  { from: "audio_review", working: "video_rendering", retry: "audio_review", run: stepRender },
  { from: "video_review", working: "youtube_uploading", retry: "video_review", run: stepYouTube },
  { from: "published", working: "email_sending", retry: "published", run: stepEmail },
];

/**
 * Runs one pipeline step for the order if one is due.
 * Returns true when a step completed and another step may follow immediately.
 */
export async function advanceProduction(orderId: string): Promise<boolean> {
  const order = await orderStore.findByIdAsync(orderId);
  if (!order || order.paymentStatus !== "paid") return false;

  const state = (order.productionState ?? "paid") as State;

  // Recover steps that crashed mid-way (function timeout etc.).
  const retryState = IN_PROGRESS_TO_RETRY[state];
  if (retryState) {
    const age = Date.now() - new Date(order.updatedAt).getTime();
    if (age > STALE_MS) {
      await fail(order, retryState, new Error(`Krok "${state}" przekroczył limit czasu.`));
      return true;
    }
    return false;
  }

  // "Piosenki dnia": the finished film waits for its hour; YouTube, then Facebook, Instagram and TikTok follow.
  if (state === "video_review" && order.freeSong?.daily && Date.now() < Date.parse(order.freeSong.daily.publishAt)) return false;

  if (state === "lyrics_ready" && order.audioOnly) return finishAudioOnly(order);

  if (state === "lyrics_ready" && order.freeSong && !order.freeSong.approvedAt) {
    await fetchSongForApproval(order);
    return false; // the admin approves the lyrics and the song in the panel (action approve_song)
  }

  const step = STEPS.find((s) => s.from === state);
  if (!step) {
    // Right after an order is delivered: catch up on other orders whose YouTube upload
    // failed earlier (daily limit). Replaces a cron — new orders drive the retries.
    if (state === "completed") await retryYouTubeUploads(2);
    return false;
  }

  if (!order.allowPublicDistribution && step.run === stepYouTube) {
    // No consent to publish (e.g. a private film made in the admin panel):
    // skip YouTube and Facebook, deliver the film by e-mail.
    if (!(await orderStore.claimProductionState(order, step.from, "published"))) return false;
    await save(order, "published", { lastError: undefined });
    return true;
  }

  if (step.run === stepRender && !(await musicReady(order).catch(async (err) => {
    await fail(order, "audio_review", err);
    return false;
  }))) {
    return false; // music still processing — the Kie callback or the next poll will retry
  }

  // The order's AI configuration: snapshot of the active version at the first step, then
  // the same version for every later step and retry (saved with the claimed state below).
  let cfg: AiConfig;
  try {
    cfg = await aiConfigForOrder(order);
  } catch (err) {
    console.error(`[pipeline] ${order.id} AI configuration unavailable:`, err);
    return false; // nothing claimed — the step runs once the configuration is reachable
  }

  if (!(await orderStore.claimProductionState(order, step.from, step.working))) return false;
  setFulfillment(order, step.working);
  await orderStore.saveAsync(order);

  // While this process works on the step it says so, so only a step whose process died
  // is recovered as stale (a slow Gemini clip can take over ten minutes).
  const heartbeat = setInterval(() => {
    void orderStore.touchProductionState(order, step.working).catch(() => undefined);
  }, HEARTBEAT_MS);
  try {
    await step.run(order, cfg);
    return true;
  } catch (err) {
    return fail(order, step.retry, err);
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * "Sama piosenka" (admin): once the music is ready, the chosen variant is copied into our storage
 * as the MP3 and the order is complete — no card, film, YouTube or e-mail.
 */
async function finishAudioOnly(order: OrderRecord): Promise<boolean> {
  const ready = await musicReady(order).catch(async (err) => {
    await fail(order, "lyrics_ready", err);
    return false;
  });
  if (!ready) return false; // music still processing — the next poll retries
  if (!(await orderStore.claimProductionState(order, "lyrics_ready", "audio_generating"))) return false;
  try {
    const idx = order.musicJob?.selectedTrackIndex ?? 0;
    const audioUrl = order.musicJob?.tracks?.[idx]?.audioUrl || order.musicJob?.audioUrl;
    if (!audioUrl) throw new Error("Brak pliku audio.");
    const res = await fetch(audioUrl);
    if (!res.ok) throw new Error(`Pobieranie audio nie powiodło się (${res.status}).`);
    const mp3 = await uploadToStorage(`audio/${order.id}/source.mp3`, Buffer.from(await res.arrayBuffer()), "audio/mpeg");
    await save(order, "completed", { assets: { ...order.assets, mp3 }, lastError: undefined });
  } catch (err) {
    await fail(order, "lyrics_ready", err);
  }
  return false;
}

/**
 * A free song waits for the admin's approval before any picture or video is made: meanwhile
 * the finished music is fetched, so the admin can listen to it in the panel.
 */
async function fetchSongForApproval(order: OrderRecord): Promise<void> {
  const job = order.musicJob;
  if (!job || job.status === "failed" || (job.status === "completed" && job.audioUrl)) return;
  try {
    await musicReady(order);
  } catch (err) {
    order.musicJob = { ...job, status: "failed" };
    order.lastError = `Muzyka: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300);
    await orderStore.saveAsync(order);
  }
}

/** Worst-case duration of the step that starts from each state (incl. waiting for providers). */
const STEP_BUDGET_MS: Partial<Record<State, number>> = {
  paid: 90_000,
  queued: 90_000,
  // Two cards, two clips and up to seven story scenes (generated in parallel).
  lyrics_ready: 240_000,
  audio_review: 240_000,
  // YouTube uploads plus Facebook, Instagram (which processes the Reel before publishing) and TikTok
  // (Post for Me, up to a minute waiting for the result).
  video_review: 300_000,
  published: 30_000,
};

/**
 * Runs consecutive steps in this invocation while the next one still fits before `deadline`.
 * Vercel rejects deep chains of a function calling itself (HTTP 508 INFINITE_LOOP_DETECTED),
 * so a hop to a fresh invocation is the exception, not one per step.
 * Returns "out_of_time" when a step is due but has to run in a new invocation.
 */
export async function runProductionSteps(orderId: string, deadline: number): Promise<"idle" | "out_of_time"> {
  while (await advanceProduction(orderId)) {
    const order = await orderStore.findByIdAsync(orderId);
    const budget = STEP_BUDGET_MS[(order?.productionState ?? "") as State] ?? 0;
    if (Date.now() + budget > deadline) return "out_of_time";
  }
  return "idle";
}

/** Time a request may spend running production steps before handing off (maxDuration 300 s). */
export const IN_PROCESS_DEADLINE_MS = 285_000;

/**
 * Starts production inside the current request instead of calling our own endpoint: a
 * request that hits a deployment while it is being replaced lost the start trigger.
 * Needs the calling route to allow `maxDuration = 300`. Outside a request (scripts, tests)
 * it falls back to the HTTP trigger.
 */
export function startProduction(orderId: string): void {
  if (runnerEnabled()) return; // the runner picks the order up within seconds
  const startedAt = Date.now();
  const run = async () => {
    try {
      const result = await runProductionSteps(orderId, startedAt + IN_PROCESS_DEADLINE_MS);
      if (result === "out_of_time") await kickProduction(orderId);
      await kickStalledProductions(orderId);
    } catch (err) {
      console.error("[pipeline] in-process start failed, handing off:", orderId, err);
      await kickProduction(orderId);
    }
  };
  try {
    after(run);
  } catch {
    void kickProduction(orderId);
  }
}

/** States in which the next step is due (or waits for the music, where a kick is harmless). */
const DUE_STATES = new Set(["paid", "queued", "lyrics_ready", "audio_review", "video_review", "published"]);
/** An order idle this long in a due state lost its hand-off and gets a new trigger. */
const STALLED_MS = 2 * 60 * 1000;

/**
 * Re-triggers orders that stopped between steps (a lost hand-off, e.g. during a deploy).
 * Runs when the admin panel opens and after every production run, so orders keep each
 * other moving. Returns how many were kicked.
 */
export async function kickStalledProductions(exceptOrderId?: string): Promise<number> {
  if (runnerEnabled()) return 0;
  const active = await orderStore.listActiveProductionIds();
  const stalled = active
    .filter((a) => a.orderId !== exceptOrderId && DUE_STATES.has(a.state)
      && Date.now() - new Date(a.updatedAt).getTime() > STALLED_MS)
    .slice(0, 5);
  await Promise.all(stalled.map((a) => kickProduction(a.orderId)));
  return stalled.length;
}

/** Triggers production for every unfinished order (watchdog / cron). */
export async function kickAllActiveProductions(): Promise<number> {
  const active = await orderStore.listActiveProductionIds();
  await Promise.all(active.map((a) => kickProduction(a.orderId)));
  return active.length;
}
