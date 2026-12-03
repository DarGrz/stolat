/**
 * Singing that matches the song: for films with singers, short Gemini clips of the card are
 * made for one chorus, each with a timed lyric script (the model moves the lips to it). The
 * same chorus clips then play in every chorus of the film, shifted to where it is sung.
 * Each clip after the first starts from the previous clip's last frame, so the singer moves
 * on without a jump between clips.
 */
import { isChorus, lyricsSectionTags, sectionsFromWords, type AlignedWord } from "./timeline";
import type { Performance } from "@/types/order";

/** Length of one generated clip. */
export const LIP_CLIP_SECONDS = 8;
/** The clip starts this long before the first sung word (mouth closed, a breath). */
const LEAD = 0.5;
/** Clips follow each other back to back (the next one continues from the last frame). */
const STEP = LIP_CLIP_SECONDS;
/** The chorus keeps its singing clip this long after its last word. */
const TAIL = 0.4;
/** Gemini sings about this much later than the times it is given: the clip is shown later. */
export const LIP_LAG = 0.3;
const MAX_CLIPS = 3;
/** A further clip is made only when it would add at least this much singing. */
const MIN_EXTRA = 2;

export interface LipWindow {
  /** Song time of the clip's first frame. */
  start: number;
  /** Timed lyric script for the model (times inside the clip). */
  script: string;
}

/** One clip shown in the film: clip `clip` from its second `from`, at film time `at`. */
export interface LipOverlay {
  clip: number;
  at: number;
  from: number;
  duration: number;
  /** The start of a chorus: the clip dissolves in from the card (a following clip cuts in). */
  fadeIn: boolean;
  /** The end of a chorus: the clip fades back into the card. */
  fadeOut: boolean;
}

export interface LipPlan {
  windows: LipWindow[];
  overlays: LipOverlay[];
}

const round = (n: number) => Math.round(n * 100) / 100;
const VOWELS = "aąeęioóuyAĄEĘIOÓUY";

/** Rough Polish syllables ("Edmundzie" → "Ed-mun-dzie"), so the model shapes each one. */
export function syllables(word: string): string {
  // Letters, with the Polish two-letter sounds kept together.
  const units = word.match(/cz|sz|rz|dż|dź|dz|ch|./giu) ?? [];
  const isVowel = (u: string) => u.length === 1 && VOWELS.includes(u);
  // Each syllable: the consonants before it and its vowel group.
  const parts: string[][] = [];
  let pending: string[] = [];
  for (let i = 0; i < units.length; i++) {
    pending.push(units[i]);
    if (isVowel(units[i]) && !(i + 1 < units.length && isVowel(units[i + 1]))) {
      parts.push(pending);
      pending = [];
    }
  }
  if (!parts.length) return word;
  parts[parts.length - 1].push(...pending);
  // Of two or more consonants between syllables, the first one closes the previous syllable.
  for (let k = 1; k < parts.length; k++) {
    const lead = parts[k].findIndex(isVowel);
    if (lead >= 2) parts[k - 1].push(...parts[k].splice(0, 1));
  }
  return parts.map((p) => p.join("")).join("-");
}

const stamp = (s: number) => {
  const t = Math.max(0, Math.min(LIP_CLIP_SECONDS, s));
  return `00:${String(Math.floor(t)).padStart(2, "0")}.${String(Math.round((t % 1) * 100) % 100).padStart(2, "0")}`;
};

/** The timed lyric script of one clip, karaoke style, with the mouth closed in the gaps. */
export function lipScript(words: AlignedWord[], start: number): string {
  const lines: string[] = [];
  let cursor = 0;
  for (const w of words) {
    const text = w.word.replace(/\s+/g, " ").trim();
    if (!text || w.startS < start - 0.05 || w.startS >= start + LIP_CLIP_SECONDS) continue;
    const from = Math.max(0, w.startS - start);
    const to = Math.max(w.endS - start, from + 0.15);
    if (from - cursor > 0.3) lines.push(`[${stamp(cursor)}–${stamp(from)}] (mouth closed, smiling)`);
    lines.push(`[${stamp(from)}–${stamp(to)}] ${syllables(text)}`);
    cursor = to;
  }
  if (LIP_CLIP_SECONDS - cursor > 0.3) lines.push(`[${stamp(cursor)}–${stamp(LIP_CLIP_SECONDS)}] (mouth closed, smiling)`);
  return lines.join("\n");
}

/**
 * Which clips to make (for the second chorus, the most typical one; the first when there is
 * only one) and where each plays in every chorus. Null without chorus timing.
 */
export function planLipSync(words: AlignedWord[] | undefined, lyrics: string | undefined): LipPlan | null {
  const clean = (words ?? []).filter((w) => typeof w.word === "string" && Number.isFinite(w.startS) && Number.isFinite(w.endS));
  if (!clean.length || !lyrics) return null;
  const sections = sectionsFromWords(clean, lyricsSectionTags(lyrics));
  const choruses = sections.map((s, i) => ({ ...s, index: i })).filter((s) => isChorus(s.tag));
  if (!choruses.length) return null;
  const ref = choruses[1] ?? choruses[0];

  const from = Math.max(LIP_LAG, ref.start - LEAD);
  const to = ref.end + TAIL;
  const windows: LipWindow[] = [];
  for (let t = from; windows.length < MAX_CLIPS && (windows.length === 0 || to - (t - STEP + LIP_CLIP_SECONDS - LIP_LAG) >= MIN_EXTRA); t += STEP) {
    windows.push({ start: round(t), script: lipScript(clean, t) });
  }
  // A clip shows the song LIP_LAG later than its script (the model sings late), so clip k
  // plays from film time start - LIP_LAG and the next one takes over exactly at its end.
  const covered = windows.at(-1)!.start + LIP_CLIP_SECONDS - LIP_LAG;

  const overlays: LipOverlay[] = [];
  for (const chorus of choruses) {
    const shift = chorus.start - ref.start;
    // Never into the next section (a verse has its own picture).
    const next = sections[chorus.index + 1]?.start ?? Infinity;
    const end = Math.min(covered + shift, chorus.end + TAIL, next);
    windows.forEach((w, k) => {
      const at = w.start - LIP_LAG + shift;
      if (at < 0 || at >= end) return;
      const until = Math.min(end, at + STEP);
      if (until - at < 0.5) return;
      overlays.push({ clip: k, at: round(at), from: 0, duration: round(until - at), fadeIn: k === 0, fadeOut: until >= end - 0.01 });
    });
  }
  return overlays.length ? { windows, overlays } : null;
}

/**
 * A duet's lyrics for the music model, with who sings each section: the verses take turns
 * (the lead first), every chorus is sung by both together. The film shows the chorus, so
 * both singers on the card move their lips to it and a voice always matches a mouth.
 */
export function duetVocalTags(lyrics: string, lead: "male" | "female"): string {
  const voice = (s: "male" | "female") => (s === "male" ? "Male Vocal" : "Female Vocal");
  const other = lead === "male" ? "female" : "male";
  let solo = 0;
  return lyrics.replace(/^(\s*)\[([^\]:]+)\]\s*$/gm, (line, indent: string, tag: string) => {
    const name = tag.trim();
    if (isChorus(name.toLowerCase())) return `${indent}[${name}: Male and Female Vocals together, in unison]`;
    if (/^(verse|bridge|pre-chorus|zwrotka|most)/i.test(name)) return `${indent}[${name}: ${voice(solo++ % 2 === 0 ? lead : other)}]`;
    return line;
  });
}

/** Who sings in the clip, from the singers on the card. */
function singers(performance: Performance): string {
  switch (performance.kind) {
    case "duet": return "The man and the woman on the card sing this song together as a duet, in unison, both into their microphones, facing the viewer. BOTH of them sing every syllable: the man's lips and the woman's lips move at the same time, in the same way, for the whole clip; neither of them is silent.";
    case "orchestra": return `The lead ${performance.lead === "male" ? "male" : "female"} singer in front of the band sings this song into the microphone, facing the viewer; the musicians play their instruments in rhythm.`;
    default: return `The ${performance.lead === "male" ? "man" : "woman"} on the card is the singer: ${performance.lead === "male" ? "he" : "she"} sings this song into the microphone, facing the viewer.`;
  }
}

/** The animation prompt of one lip-synced clip. */
export function lipSyncPrompt(performance: Performance, script: string): string {
  return [
    "Animate this exact image into an 8-second clip at 24 fps. Locked camera, no zoom, no cuts.",
    "Keep every piece of lettering, the card, the flowers and gifts exactly as they are, pixel for pixel, sharp and unchanged for the whole clip.",
    "The song lyrics are only sung, never written: never add, change, replace or animate any word on the card or anywhere in the picture. Nothing ever covers the lettering.",
    singers(performance),
    "The singing follows this timed lyric script exactly, like a karaoke track. Each line shows the time range and the Polish syllables sung in it; the lips, jaw and mouth shape form each syllable exactly in its time range (wide open on vowels, lips closing on \"m\", \"b\", \"p\"). When a line says mouth closed, the mouth stays closed. The words are also sung out loud, clearly, exactly in this timing:",
    script,
    "Natural breathing, small expressive head and shoulder movements on the beat, a warm smile between phrases.",
  ].join("\n");
}
