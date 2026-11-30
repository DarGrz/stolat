/**
 * Song-synced storyboard for the film: the animated name card plays during the choruses,
 * still scenes with camera motion fill the verses and the bridge, and a finale closes the song.
 * Section boundaries come from the karaoke timing: Kie marks line ends with "\n" and the
 * end of a section with "\n\n".
 */

export type SceneRole = "performers" | "occasion" | "mood" | "interest" | "finale";
export type Motion = "in" | "out" | "left" | "right" | "up";

export type StorySegment =
  | { start: number; kind: "card" }
  | { start: number; kind: "scene"; scene: number; motion: Motion };

export interface AlignedWord {
  word: string;
  startS: number;
  endS: number;
}

export const SCENE_MOTION: Record<SceneRole, Motion> = {
  occasion: "in",
  mood: "right",
  interest: "left",
  performers: "out",
  finale: "up",
};

/** Shortest time a scene or the card stays on screen. */
const MIN_SEGMENT = 3.5;
/** How long before the last sung word the finale comes in. */
const FINALE_LEAD = 5;
/** Fallback rhythm when the timing has no section marks. */
const FALLBACK_CARD_INTRO = 18;
const FALLBACK_BLOCK = 8;

interface Section {
  start: number;
  end: number;
  tag: string;
}

/** Section tags of our lyrics in order, e.g. ["chorus", "verse 1", "chorus", ...]. */
export function lyricsSectionTags(lyrics: string): string[] {
  return [...lyrics.matchAll(/^\s*\[([^\]]+)\]\s*$/gm)].map((m) => m[1].trim().toLowerCase());
}

function sectionsFromWords(words: AlignedWord[], tags: string[]): Section[] {
  const sections: Section[] = [];
  let start: number | null = null;
  for (const w of words) {
    if (!Number.isFinite(w.startS) || !Number.isFinite(w.endS)) continue;
    if (start === null) start = w.startS;
    if (/\n\s*\n/.test(w.word)) {
      sections.push({ start, end: w.endS, tag: tags[sections.length] ?? "chorus" });
      start = null;
    }
  }
  const last = words.at(-1);
  if (start !== null && last) sections.push({ start, end: last.endS, tag: tags[sections.length] ?? "chorus" });
  return sections;
}

const isChorus = (tag: string) => tag.includes("chorus") || tag.includes("refren");

/**
 * Builds the storyboard. `scenes` lists the roles of the scene images in the order they
 * were uploaded (their index is what the worker receives). Returns only the card when
 * there are no scenes. `until` cuts the storyboard (e.g. the 30 s Short).
 */
export function buildStoryTimeline(params: {
  words?: AlignedWord[];
  lyrics?: string;
  scenes: SceneRole[];
  until?: number;
}): StorySegment[] {
  const { scenes, until } = params;
  const card: StorySegment = { start: 0, kind: "card" };
  if (scenes.length === 0) return [card];

  const finale = scenes.indexOf("finale");
  const verseQueue = scenes
    .map((role, index) => ({ role, index }))
    .filter((s) => s.role !== "finale");
  const performers = scenes.indexOf("performers");
  let next = 0;
  const take = (prefer?: number): StorySegment & { kind: "scene" } => {
    if (prefer !== undefined && prefer >= 0) {
      return { start: 0, kind: "scene", scene: prefer, motion: SCENE_MOTION[scenes[prefer]] };
    }
    const pick = verseQueue.length ? verseQueue[next++ % verseQueue.length] : { role: "finale" as SceneRole, index: finale };
    return { start: 0, kind: "scene", scene: pick.index, motion: SCENE_MOTION[pick.role] };
  };

  const words = (params.words ?? []).filter((w) => typeof w.word === "string");
  const sections = sectionsFromWords(words, lyricsSectionTags(params.lyrics ?? ""));
  const segments: StorySegment[] = [];
  const push = (segment: StorySegment) => {
    const prev = segments.at(-1);
    // Same picture twice in a row: keep the earlier one running.
    if (prev && prev.kind === segment.kind && (prev.kind === "card" || (segment.kind === "scene" && prev.scene === segment.scene))) return;
    if (prev && segment.start - prev.start < MIN_SEGMENT) {
      // Too short to register — let the previous picture run instead (the first segment always stays).
      if (segments.length > 1) return;
    }
    segments.push(segment);
  };

  if (sections.length >= 3) {
    sections.forEach((section, i) => {
      // A section's picture starts where the previous section ended (covers instrumental gaps).
      const start = i === 0 ? 0 : sections[i - 1].end;
      if (isChorus(section.tag)) {
        push({ ...card, start });
      } else if (section.tag.includes("bridge")) {
        push({ ...take(performers >= 0 ? performers : undefined), start });
      } else {
        const mid = (start + section.end) / 2;
        push({ ...take(), start });
        if (section.end - start >= MIN_SEGMENT * 2) push({ ...take(), start: mid });
      }
    });
    // The finale comes in over the last words, so it is not just a flash after the song ends.
    const lastSection = sections.at(-1)!;
    const finaleStart = Math.max(lastSection.start + MIN_SEGMENT, lastSection.end - FINALE_LEAD);
    if (finale >= 0) push({ start: finaleStart, kind: "scene", scene: finale, motion: SCENE_MOTION.finale });
  } else {
    // No usable section marks: card first, then alternate scenes and the card.
    const end = until ?? Math.max(60, words.at(-1)?.endS ?? 120);
    push(card);
    let t = FALLBACK_CARD_INTRO;
    let i = 0;
    while (t < end - FALLBACK_BLOCK) {
      push(i % 3 === 2 ? { ...card, start: t } : { ...take(), start: t });
      t += FALLBACK_BLOCK;
      i++;
    }
    if (finale >= 0) push({ start: t, kind: "scene", scene: finale, motion: SCENE_MOTION.finale });
  }

  const cut = until === undefined ? segments : segments.filter((s) => s.start < until - MIN_SEGMENT || s.start === 0);
  return cut.map((s) => ({ ...s, start: Math.round(s.start * 100) / 100 }));
}
