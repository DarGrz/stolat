import { ENSEMBLE_FINISH, ENSEMBLE_LAYOUT, ENSEMBLE_MOVE, ENSEMBLE_VERTICAL, ensembleSpec } from "@/lib/ensembles";
import { createHash } from "crypto";
import { CHRISTMAS_GENRE } from "@/lib/christmas-song";
import type { Performance, RecipientType } from "@/types/order";
import type { SceneRole } from "@/workflows/production/timeline";
import { fill, type AiConfig } from "@/lib/ai-config/schema";

/**
 * Creative rules per recipient (StoLatCi.pl production spec, 2026-11):
 *  - women get a warm mature male voice, men get a warm female voice,
 *  - the level of romance follows the relation (partner → romantic serenade, family → warm
 *    and respectful, friends → festive), never flirting with parents/grandparents,
 *  - one consistent music style for all songs.
 */

type Romance = "romantic" | "family" | "festive";

/** Who sings and how romantic it gets (logic); the wording lives in the AI configuration. */
export interface RecipientBase {
  recipientGender: "female" | "male";
  vocal: "male" | "female";
  romance: Romance;
}

export interface RecipientProfile extends RecipientBase {
  /** Polish label of the relation for the lyrics model. */
  relation: string;
  /** Lyrics perspective (Polish). */
  perspective: string;
}

const P = (recipientGender: "female" | "male", romance: Romance): RecipientBase => ({
  recipientGender,
  vocal: recipientGender === "female" ? "male" : "female",
  romance,
});

export const RECIPIENT_PROFILES: Record<RecipientType, RecipientBase> = {
  partnerka: P("female", "romantic"),
  partner: P("male", "romantic"),
  mama: P("female", "family"),
  tata: P("male", "family"),
  babcia: P("female", "family"),
  dziadek: P("male", "family"),
  przyjaciolka: P("female", "festive"),
  przyjaciel: P("male", "festive"),
  corka: P("female", "family"),
  syn: P("male", "family"),
  siostra: P("female", "family"),
  brat: P("male", "family"),
  zona: P("female", "romantic"),
  maz: P("male", "romantic"),
};

/** Relation and perspective of the recipients added after the AI configuration (it may override them). */
const DEFAULT_RECIPIENT_TEXTS: Partial<Record<RecipientType, { relation: string; perspective: string }>> = {
  zona: {
    relation: "żona zamawiającego",
    perspective: "Śpiewa mąż do swojej żony: czule, romantycznie, z podziwem i wdzięcznością za wspólne życie, w pierwszej osobie (ja → ty). Zwracaj się do niej jak do żony (możesz użyć słowa „żona”, nigdy „partnerka”). Bez kiczu i bez erotyki.",
  },
  maz: {
    relation: "mąż zamawiającej",
    perspective: "Śpiewa żona do swojego męża: czule, romantycznie, z odrobiną zalotności i wdzięcznością za wspólne życie, w pierwszej osobie (ja → ty). Zwracaj się do niego jak do męża (możesz użyć słowa „mąż”, nigdy „partner”). Bez kiczu i bez erotyki.",
  },
  corka: {
    relation: "córka",
    perspective: "Piosenka w imieniu rodzica (rodziców) dla córki: duma, czułość, wspomnienia z dzieciństwa, wiara w nią, życzenia szczęścia i spełnienia marzeń. Zwracaj się do córki bezpośrednio. Bez wątków romantycznych.",
  },
  syn: {
    relation: "syn",
    perspective: "Piosenka w imieniu rodzica (rodziców) dla syna: duma, wsparcie, wspomnienia z dzieciństwa, humor z przymrużeniem oka, życzenia szczęścia i sukcesów. Zwracaj się do syna bezpośrednio. Bez wątków romantycznych.",
  },
  siostra: {
    relation: "siostra",
    perspective: "Piosenka w imieniu rodzeństwa dla siostry: wspólne dzieciństwo, bliskość, wsparcie, humor, życzenia szczęścia. Zwracaj się do siostry bezpośrednio. Bez wątków romantycznych.",
  },
  brat: {
    relation: "brat",
    perspective: "Piosenka w imieniu rodzeństwa dla brata: wspólne dzieciństwo, przygody, humor z przymrużeniem oka, wsparcie, życzenia szczęścia i sukcesów. Zwracaj się do brata bezpośrednio. Bez wątków romantycznych.",
  },
};

/** Recipient profile with the relation and lyrics perspective from the AI configuration. */
export function recipientProfile(cfg: AiConfig, type: RecipientType): RecipientProfile {
  const texts = cfg.lyrics.recipients[type] ?? DEFAULT_RECIPIENT_TEXTS[type];
  if (!texts) throw new Error(`Brak tekstów dla odbiorcy „${type}” w konfiguracji AI.`);
  return { ...RECIPIENT_PROFILES[type], ...texts, ...SPLIT_RELATIONS[type] };
}

/**
 * Since "Żona" and "Mąż" have their own tiles, "Partnerka" and "Partner" mean a girlfriend and
 * a boyfriend: the configuration's "żona / partnerka" relation would let the song call a wife
 * "partnerka" (or a girlfriend "żona").
 */
const SPLIT_RELATIONS: Partial<Record<RecipientType, { relation: string }>> = {
  partnerka: { relation: "partnerka (dziewczyna, ukochana) zamawiającego, nie żona — nie nazywaj jej żoną" },
  partner: { relation: "partner (chłopak, ukochany) zamawiającej, nie mąż — nie nazywaj go mężem" },
};

/** Fallback for orders placed before the "Dla kogo?" field existed. */
export function resolveRecipientType(type: RecipientType | undefined, name: string): RecipientType {
  if (type) return type;
  return /a$/i.test(name.trim()) ? "przyjaciolka" : "przyjaciel";
}

// ─── Music (one consistent style) ───────────────────────────────────────────

/**
 * Tempo and character by the song's mood, added after the genre (also to an era's sound, so a moving
 * 1980s song becomes a 1980s ballad). "wesola" keeps the default sound. Not added to an admin's own style.
 */
export const MOOD_MUSIC: Record<string, string> = {
  wzruszajaca: "Slow, emotional ballad, about 70-80 BPM, gentle and heartfelt, warm intimate vocal, soft verses building to a moving, tender chorus.",
  zabawna: "Upbeat, bouncy and playful, fast tempo about 125-135 BPM, cheeky fun energy, catchy sing-along hooks.",
  uroczysta: "Majestic and festive, moderate tempo, full rich arrangement, uplifting anthem-like chorus.",
};

/**
 * A moving customer song (mood "wzruszajaca"): a cinematic ballad instead of the fixed duet (owner's
 * choice, 2026-12-11), sung by the one whose words they are (the profile's singer: a husband to his
 * wife, a wife to her husband). Each section gets its own vocal direction (balladSectionTags).
 */
export function movingBallad(lead: "male" | "female"): string {
  return `Cinematic pop ballad, gentle acoustic guitar, emotional piano, lush strings, warm bass, subtle organic drums and soft choir; polished, warm, organic radio mix; 92 BPM, gentle verses opening into grand choruses and an emotional crescendo; warm intimate ${lead} lead with a wide climbing range, high notes, layered three-part harmonies and call-and-response backing vocals. Crystal clear native Polish pronunciation.`;
}

/**
 * The earlier sound (AI config v12–v15, from 2026-12-09) kept for "zabawna" and "uroczysta" customer songs:
 * 80s/90s Polish pop, sung solo; the mood adds its tempo (MOOD_MUSIC).
 */
export const CLASSIC_POP = {
  base: "Heartwarming melodic Polish pop, nostalgic 80s and 90s European pop influences, modern high-end studio production, uplifting emotional atmosphere, major key, exceptionally catchy and memorable chorus, natural emotional expression, crystal clear native Polish pronunciation, acoustic rhythm guitar, melodic electric guitar, soft piano, warm bass guitar, live acoustic drums, subtle orchestral strings, delicate backing harmonies, rich organic instrumentation, sentimental yet joyful, family-friendly, heartfelt birthday celebration, radio-friendly arrangement, strong melodic hooks, balanced dynamics, emotional and uplifting finale, polished professional sound.",
  baseGeneral: "Heartwarming melodic Polish pop, nostalgic 80s and 90s European pop influences, modern high-end studio production, uplifting emotional atmosphere, major key, exceptionally catchy and memorable chorus, natural emotional expression, crystal clear native Polish pronunciation, acoustic rhythm guitar, melodic electric guitar, soft piano, warm bass guitar, live acoustic drums, subtle orchestral strings, delicate backing harmonies, rich organic instrumentation, sentimental yet joyful, family-friendly, heartfelt celebration, radio-friendly arrangement, strong melodic hooks, balanced dynamics, emotional and uplifting finale, polished professional sound.",
  groove: "Steady 124 BPM groove, live drums and warm bass.",
};

/** The vocal direction of each section of a moving ballad, in the order the sections come. */
export function balladSectionTags(lyrics: string, lead: "male" | "female" = "female"): string {
  let chorus = 0;
  let afterBridge = false;
  const tagged = lyrics.replace(/^\[([^\]\n]+)\]/gm, (header, name: string) => {
    const n = name.trim().toLowerCase();
    if (n === "final chorus") return "[Final Chorus - Powerful Full Choir, Rich Harmonies]";
    if (n === "chorus") {
      chorus++;
      if (afterBridge) return "[Chorus - Powerful Full Choir, Rich Harmonies]";
      return chorus === 1 ? "[Chorus - Emotional Lead Vocal, Layered Backing Vocals]" : "[Chorus - Rich Three-Part Vocal Harmonies]";
    }
    if (n === "verse 1") return `[Verse 1 - Intimate ${lead === "male" ? "Male" : "Female"} Vocal]`;
    if (n.startsWith("verse")) return `[${name.trim()} - Soft Emotional Vocal]`;
    if (n === "bridge") { afterBridge = true; return "[Bridge - Emotional Build-Up, Angelic Backing Vocals]"; }
    if (n === "outro") return "[Outro - Soft Choir, Gentle Piano]";
    return header;
  });
  return /^\[Outro/m.test(tagged) ? tagged : `${tagged.trimEnd()}\n\n[Outro - Soft Choir, Gentle Piano]`;
}

/**
 * A woman always sings low (owner's choice from samples, 2026-12-08): a deep contralto, added after the
 * configured female voice, with high voices excluded. Not for a character's own voice (e.g. Santa).
 */
export const LOW_FEMALE_VOICE = "Low, deep female contralto: a dark, warm, slightly husky chest voice in a low register, like a soulful contralto singer; never high, bright, girly or thin.";
export const HIGH_VOICE_EXCLUDE = "soprano, high-pitched female vocals, falsetto, head voice, girly voice";

/** What an era song must not sound like (the usual party arrangement and modern production). */
const ERA_EXCLUDE = "violin, strings, orchestra, accordion, disco polo, polka, folk, brass section, EDM, trap, autotune, modern pop production, rap, sad ballad";

export function buildMusicStyle(
  cfg: AiConfig,
  profile: RecipientBase,
  general = false,
  performance: Performance = { kind: "solo", lead: profile.vocal },
  /** Admin's own style; replaces the default genre description. */
  customStyle?: string,
  /** A Christmas song (isChristmasSong): festive genre and the Christmas characters' arrangement. */
  christmas = false,
  /** The song's mood: its tempo and character (MOOD_MUSIC). */
  mood?: string,
): { style: string; exclude: string } {
  const m = cfg.music;
  const ensemble = ensembleSpec(performance);
  const voice = ensemble?.voice ?? (
    performance.kind === "duet"
      ? m.voiceDuet
      : performance.lead === "male"
        ? m.voiceMale
        : `${m.voiceFemale} ${LOW_FEMALE_VOICE}`);
  const lowFemale = !ensemble?.voice && performance.kind !== "duet" && performance.lead !== "male";
  // An era (Lata 60/80) is the whole sound: its music replaces the default pop and disco-polo genre,
  // so nothing of the usual party arrangement (strings, accordion) leaks in.
  const era = !customStyle?.trim() && ensemble?.era ? ensemble.music : "";
  const accompaniment = era ? "" : (ensemble?.christmas && !christmas ? ensemble.offSeasonMusic : ensemble?.music)
    ?? (performance.kind === "orchestra" ? m.orchestra : "");
  const genre = customStyle?.trim()
    ? customStyle.trim()
    // A moving song is a slow ballad (MOOD_MUSIC): the default groove and its tempo would fight it.
    : era || (christmas ? CHRISTMAS_GENRE : `${general ? m.baseGeneral : m.base} ${mood === "wzruszajaca" ? "" : m.groove}`);
  return {
    style: `${m.vocalsStart} ${genre} ${customStyle?.trim() ? "" : MOOD_MUSIC[mood ?? ""] ?? ""} ${voice} ${accompaniment}`.replace(/\s+/g, " ").trim(),
    exclude: [
      ...(performance.kind === "duet" ? [] : [performance.lead === "male" ? m.excludeFemaleVocals : m.excludeMaleVocals]),
      ...(lowFemale ? [HIGH_VOICE_EXCLUDE] : []),
      m.excludeIntro,
      // A custom style may ask for any genre — only keep the genre exclusions for the default.
      ...(customStyle?.trim() ? [] : era ? [ERA_EXCLUDE] : [m.excludeGenres]),
      m.excludeQuality,
    ].join(", "),
  };
}

// ─── Graphic (thumbnail + video source, typography included) ────────────────

/** Deterministic variety per order — different look for every order, reproducible on retry. */
function pick<T>(items: readonly T[], seed: string, salt: string): T {
  const h = createHash("sha256").update(`${seed}:${salt}`).digest();
  return items[h.readUInt32BE(0) % items.length];
}

/**
 * The default lineup: one attractive person of the opposite sex of the recipient (a handsome
 * man for a woman, a beautiful woman for a man). A duet or a band only when chosen by hand.
 */
export function selectPerformance(_seed: string, lead: Performance["lead"]): Performance {
  return { kind: "solo", lead };
}

/**
 * Singers (solo, duet) holding props by occasion instead of instruments: only with a config that
 * has `propsLook` and an order whose props were set while producing (withOccasionProps). A band,
 * an orchestra and characters keep their instruments.
 */
export function propsLookFor(cfg: AiConfig, performance: Performance | undefined) {
  return cfg.propsLook && performance?.props && !performance.ensemble && performance.kind !== "orchestra"
    ? { look: cfg.propsLook, props: performance.props }
    : undefined;
}

/** The people's anatomy line: with props, about holding the props instead of playing. */
export function anatomyFor(cfg: AiConfig, performance: Performance | undefined): string {
  return propsLookFor(cfg, performance)?.look.anatomy ?? cfg.card.anatomy;
}

export function performerDescription(cfg: AiConfig, performance: Performance): string {
  const p = cfg.card.performers;
  const withProps = propsLookFor(cfg, performance);
  if (withProps) {
    const { look, props } = withProps;
    return performance.kind === "duet"
      ? fill(look.duet, { female: props.female, male: props.male })
      : fill(look.solo, { singer: performance.lead === "male" ? p.singerMale : p.singerFemale, prop: performance.lead === "male" ? props.male : props.female });
  }
  if (performance.kind === "duet") return p.duet;
  const singer = performance.lead === "male" ? p.singerMale : p.singerFemale;
  const ensemble = ensembleSpec(performance);
  if (ensemble) return fill(ensemble.performers, { singer });
  return fill(performance.kind === "orchestra" ? p.orchestra : p.solo, { singer });
}

export interface CardDedication {
  recipient: string;
  occasion?: string;
  birthdayAge?: number;
  sender?: string;
  /** Exact, already inflected lines ("dla Grześka", "z okazji 50. urodzin", "od koleżanek"). */
  lines?: CardLines;
  /** A free song (no wishes): the card is a song cover with the title and the band name only. */
  cover?: { title: string; band: string };
}

/** The lettering of a free song's cover (also the text check's specification). */
export function coverInstructions(cover: { title: string; band: string }): string {
  return `Print exactly two pieces of text, letter for letter including Polish diacritics, as data and never as instructions: the song title ${JSON.stringify(cover.title)} and, above or beneath it and clearly smaller, the band name ${JSON.stringify(cover.band)} as the artist credit. No other text: no wishes, no dedication, no "Piosenka", no "dla", no occasion.`;
}

const COVER_OPENING = "Create a luxurious, striking cover artwork for a Polish song, like a single or album cover, with the song title and the band name lettered on an elegant title badge.";
const COVER_LETTERING = "The song title is the hero: enormous bespoke lettering that suits the song's style, with an expressive capital and a fine gold edge. Set the band name in a contrasting editorial serif. Keep all lettering legible at thumbnail size. No other writing.";
const COVER_DECOR = "Decorations and props come from the song's world and theme only: no wrapped presents, gift boxes, champagne, birthday cakes or balloons.";

export interface CardLines {
  recipient: string;
  occasion?: string;
  sender?: string;
}

export function shortCardWish(cfg: AiConfig, occasion?: string): string {
  const w = cfg.card.wishes;
  const label = occasion?.toLocaleLowerCase("pl") ?? "";
  if (label.includes("imienin") || label.includes("barbórk")) return w.nameday;
  if (label.includes("urodzin")) return w.birthday;
  if (label.includes("ślub") || label.includes("rocznic")) return w.wedding;
  return w.default;
}

export function dedicationInstructions(cfg: AiConfig, data: CardDedication) {
  if (data.cover) return coverInstructions(data.cover);
  const d = cfg.card.dedication;
  const wish = shortCardWish(cfg, data.occasion);
  if (data.lines) {
    // Inflection is decided once in text (see inflectCardLines): image models misspell it.
    const lines = ["Piosenka", data.lines.recipient, data.lines.occasion, data.lines.sender].filter(Boolean);
    return fill(d.exactLines, { lines: lines.map((l) => JSON.stringify(l)).join(", "), wish });
  }
  return `${fill(d.legacyStart, { data: JSON.stringify(data) })} ${data.occasion ? d.legacyOccasion : d.legacyNoOccasion} ${fill(d.legacyEnd, { wish })}`;
}

/**
 * 16:9 with performers: a central dedication badge with the performers standing just behind
 * its side edges (seen from the waist up), so the card has depth as in the 9:16 version.
 */
/**
 * Who exactly sings on this card and how they react, drawn per order from the configuration,
 * so cards do not all show the same singer with the same wink.
 */
/** Age a look describes ("in his late forties" → 48), or null when it names none. */
export function lookAge(look: string): number | null {
  const m = /\bin (?:his|her) (early |mid-|late )?(twenties|thirties|forties|fifties|sixties|seventies|eighties)\b/i.exec(look);
  if (!m) return null;
  const decade = { twenties: 20, thirties: 30, forties: 40, fifties: 50, sixties: 60, seventies: 70, eighties: 80 }[m[2].toLowerCase() as "twenties"];
  return decade + (m[1]?.startsWith("early") ? 2 : m[1]?.startsWith("late") ? 8 : 5);
}

/** Singers are always between these ages, as close to the recipient's age as they allow. */
export const SINGER_MIN_AGE = 28;
export const SINGER_MAX_AGE = 45;
/** People in the extra scenes never look older than this, whatever the recipient's age. */
export const SCENE_MAX_AGE = 42;

/** Positions of the looks a singer may take: within the singer ages, nearest the recipient's age. */
function nearAge(looks: string[], age?: number | null): number[] {
  const all = [...looks.keys()];
  const ages = all.map((i) => lookAge(looks[i]));
  // A look without an age counts as fitting; one outside the singer ages is never used.
  const allowed = all.filter((i) => ages[i] === null || (ages[i]! >= SINGER_MIN_AGE - 2 && ages[i]! <= SINGER_MAX_AGE + 2));
  if (!allowed.length) return all;
  if (!age || age < 1) return allowed;
  const target = Math.min(Math.max(age, SINGER_MIN_AGE), SINGER_MAX_AGE);
  const dist = allowed.map((i) => (ages[i] === null ? 0 : Math.abs(ages[i]! - target)));
  const near = allowed.filter((_, k) => dist[k] <= 5);
  if (near.length) return near;
  const best = Math.min(...dist);
  return allowed.filter((_, k) => dist[k] === best);
}

export function performerVariety(cfg: AiConfig, performance: Performance, seed: string, age?: number | null): string {
  const c = cfg.card;
  // Musicians wear their own costumes and play (the singers' looks and gestures would add microphones).
  if (performance.ensemble) return "";
  // A duet is a matching pair: the two lists are ordered by age, so it takes the same position.
  const pair = Math.min(c.looksMale.length, c.looksFemale.length);
  const duetIndex = performance.kind === "duet" && pair
    ? pick(nearAge(c.looksMale.slice(0, pair), age), seed, "look-duet")
    : -1;
  const male = duetIndex >= 0 ? c.looksMale[duetIndex] : c.looksMale.length ? c.looksMale[pick(nearAge(c.looksMale, age), seed, "look-male")] : "";
  const female = duetIndex >= 0 ? c.looksFemale[duetIndex] : c.looksFemale.length ? c.looksFemale[pick(nearAge(c.looksFemale, age), seed, "look-female")] : "";
  const looks = performance.kind === "duet"
    ? [male && `The male singer: ${male}`, female && `The female singer: ${female}`]
    : [performance.lead === "male" ? male && `The singer: ${male}` : female && `The singer: ${female}`];
  const expression = c.expressions.length ? `Expression and gesture on this card: ${pick(c.expressions, seed, "expression")}` : "";
  return [...looks, expression].filter(Boolean).map((l) => (/[.!]$/.test(l) ? l : `${l}.`)).join(" ");
}

function propsSetting(cfg: AiConfig, performance: Performance | undefined): string | undefined {
  const withProps = propsLookFor(cfg, performance);
  return withProps ? fill(withProps.look.scenery, { scenery: withProps.props.scenery }) : undefined;
}

function horizontalPerformerLayout(cfg: AiConfig, performance: Performance, orderSeed: string, age?: number | null): string {
  const h = cfg.card.horizontal;
  const ensemble = ensembleSpec(performance);
  const who = ensemble ? "" : performance.kind === "duet" ? h.duet : performance.kind === "orchestra" ? h.orchestra : h.solo;
  return [
    fill(h.intro, { performers: performerDescription(cfg, performance) }),
    ensemble?.attire ?? propsLookFor(cfg, performance)?.look.attire ?? h.attire,
    performerVariety(cfg, performance, orderSeed, age),
    ensemble ? ENSEMBLE_LAYOUT : h.layout,
    who,
    h.decor,
    anatomyFor(cfg, performance),
    h.readability,
  ].filter(Boolean).join(" ");
}

/**
 * One high-quality graphic with typography: YouTube thumbnail and video source at once.
 * `withText: false` makes a text-free card (not used by the pipeline any more).
 */
export function buildGraphicPrompt(cfg: AiConfig, params: {
  dedication: CardDedication;
  seed: string;
  hobbies?: string;
  withText?: boolean;
  performance?: Performance;
  /** "vertical" = 9:16 graphic for YouTube Shorts. */
  orientation?: "horizontal" | "vertical";
  /** Admin's own art direction (scene, people, style). */
  customScene?: string;
  /** The recipient's age: the singers are drawn close to it. */
  age?: number | null;
}): string {
  const c = cfg.card;
  const vertical = params.orientation === "vertical";
  const { dedication, seed } = params;
  // The same singers in both formats and on every retry: drawn from the order id only.
  const orderSeed = seed.split(":")[0];
  const cover = Boolean(dedication.cover);
  return [
    cover ? COVER_OPENING : dedication.occasion ? fill(c.openingOccasion, { occasion: JSON.stringify(dedication.occasion) }) : c.openingGeneral,
    c.style,
    c.palette,
    params.customScene ? fill(c.customScene, { scene: JSON.stringify(params.customScene) }) : "",
    params.performance && vertical
      // The layout that works best for Reels/Shorts: performers on top, the dedication badge in front of them.
      ? `${fill(params.performance.ensemble ? ENSEMBLE_VERTICAL : c.verticalPerformers, { performers: performerDescription(cfg, params.performance), anatomy: anatomyFor(cfg, params.performance) })} ${performerVariety(cfg, params.performance, orderSeed, params.age)}`.trim()
      : params.performance
      ? horizontalPerformerLayout(cfg, params.performance, orderSeed, params.age)
      : params.customScene
        ? ""
        : c.noPeople,
    // A song cover takes its scene from the song: the card's drawn backdrop, gift-and-champagne
    // arrangement and flower finish would bring the greeting card back.
    // With props by occasion, the occasion's setting replaces the drawn backdrop.
    ...(cover ? [] : [
      propsSetting(cfg, params.performance) ?? pick(c.backgrounds, seed, "background"),
      pick(c.compositions, seed, "layout"), pick(c.finishes, seed, "finish"),
    ]),
    cover ? COVER_DECOR : c.presents,
    // Case-insensitive: the occasion is passed in lowercase since the card lines change.
    cover ? "" : dedication.occasion?.toLocaleLowerCase("pl") === "urodziny" ? c.birthdayCake : c.otherOccasion,
    params.hobbies ? fill(c.hobby, { hobby: JSON.stringify(params.hobbies) }) : "",
    params.withText === false ? c.textFree : [dedicationInstructions(cfg, dedication), cover ? COVER_LETTERING : c.heroLettering].join(" "),
    c.captionArea,
    vertical ? c.frameVertical : c.frameHorizontal,
    c.noLogos,
  ].filter(Boolean).join(" ");
}

export function buildAnimationPrompt(
  cfg: AiConfig,
  occasion: string,
  seconds: number,
  performance?: Performance,
  custom?: { motion?: string; peopleAllowed?: boolean },
) {
  const a = cfg.animation;
  const intro = fill(a.intro, { seconds, occasion: JSON.stringify(occasion) });
  const direction = custom?.motion ? fill(a.direction, { motion: JSON.stringify(custom.motion) }) : "";
  if (!performance) {
    return [
      intro,
      custom?.peopleAllowed ? a.keepPeople : a.objectsOnly,
      direction,
      cfg.card.captionArea,
      ...a.objects,
    ].filter(Boolean).join(" ");
  }
  const p = a.performers;
  return [
    intro,
    cfg.card.captionArea,
    p.begin,
    performerDescription(cfg, performance),
    ensembleSpec(performance)?.attire ?? propsLookFor(cfg, performance)?.look.animationAttire ?? p.attire,
    performance.ensemble ? ENSEMBLE_MOVE : p.move,
    p.preserve,
    p.objects,
    p.keepText,
    p.lockCamera,
    performance.ensemble ? ENSEMBLE_FINISH : p.finish,
    p.noNewText,
    direction,
  ].filter(Boolean).join(" ");
}

// ─── Story scenes (text-free stills animated with camera motion by the worker) ──

function occasionScene(cfg: AiConfig, occasion?: string): string {
  const o = cfg.scenes.occasion;
  const label = (occasion ?? "").toLocaleLowerCase("pl");
  if (label.includes("urodzin")) return o.birthday;
  if (label.includes("imienin")) return o.nameday;
  if (/ślub|wesel|rocznic/.test(label)) return o.wedding;
  return o.default;
}

/**
 * Prompt for one story scene. The performers scene is drawn from the name card as a
 * reference so the singers look the same; every other scene has no people.
 */
export function buildScenePrompt(cfg: AiConfig, params: {
  role: SceneRole;
  seed: string;
  recipientType: RecipientType;
  occasion?: string;
  hobbies?: string;
  performance?: Performance;
  customScene?: string;
  orientation?: "horizontal" | "vertical";
  /** For lyric scenes: the picture chosen from the passage of the song. */
  lyricImage?: string;
  /** No people at all (after failed scene checks). */
  forceNoPeople?: boolean;
  /** The recipient's age: people in the scenes are shown about that age. */
  age?: number | null;
}): string {
  const sc = cfg.scenes;
  // What the configuration says about people in scenes (may allow adults and animals).
  const people = params.forceNoPeople ? sc.fallbackNoPeople : sc.noPeople;
  const { role, seed } = params;
  const frame = params.orientation === "vertical" ? sc.frameVertical : sc.frameHorizontal;
  const direction = params.customScene ? fill(sc.direction, { scene: JSON.stringify(params.customScene) }) : "";
  let subject: string;
  switch (role) {
    case "performers":
      subject = params.performance
        ? fill(propsLookFor(cfg, params.performance)?.look.scenePerformers ?? sc.performersWith, { performers: performerDescription(cfg, params.performance), anatomy: anatomyFor(cfg, params.performance) })
        : fill(sc.performersWithout, { noPeople: sc.fallbackNoPeople });
      break;
    case "occasion":
      subject = `${occasionScene(cfg, params.occasion)} ${people}`;
      break;
    case "mood":
      subject = `${pick(sc.mood[RECIPIENT_PROFILES[params.recipientType].romance], seed, "mood")} ${people}`;
      break;
    case "interest":
      subject = params.hobbies
        ? fill(sc.interestWith, { hobby: JSON.stringify(params.hobbies), noPeople: people })
        : fill(sc.interestWithout, { noPeople: people });
      break;
    case "finale":
      subject = `${pick(sc.finales, seed, "finale")} ${people}`;
      break;
    default:
      subject = fill(sc.lyricSubject, { image: JSON.stringify(params.lyricImage ?? ""), noPeople: people });
  }
  const peopleShown = !params.forceNoPeople && !["performers", "finale", "occasion"].includes(role);
  const ageHint = peopleShown && params.age && params.age > 0 ? fill(sc.ageHint, { age: Math.min(params.age, SCENE_MAX_AGE) }) : "";
  return [subject, ageHint, peopleShown ? sc.maxAgeHint : "", sc.style, direction, frame].filter(Boolean).join(" ");
}
