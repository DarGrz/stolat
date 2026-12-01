import { GoogleGenAI, Type } from "@google/genai";
import { createHash } from "crypto";
import { z } from "zod";
import { fill, type AiConfig } from "@/lib/ai-config/schema";
import { GIFT_VISUAL_STYLE } from "@/services/visuals/brand-style";
import type { MusicStyle, OccasionType, SongMood } from "@/types/order";

export const LYRICS_PROMPT_VERSION = "v2-folkpop-2026-11";

export const geminiLyricsPayloadSchema = z.object({
  title: z.string().min(3).max(120),
  lyrics: z.string().min(40),
  theme: z.string().min(2).max(120),
  rhymeScheme: z.enum(["AABB", "ABAB", "ABCB"]),
  syllables: z.number().int().min(6).max(12),
});

export const generatedLyricsSchema = geminiLyricsPayloadSchema.extend({
  musicPrompt: z.string().min(10).max(600),
  animationPrompt: z.string().min(10).max(500),
  scenePrompts: z.array(z.string()).length(3),
  mood: z.string().min(2).max(60),
  shortsHooks: z.array(z.string()).max(4).optional(),
});

export interface LyricsValidationResult {
  ok: boolean;
  errors: string[];
  similarityScore: number;
  attempts: number;
}

export type GeneratedLyrics = z.infer<typeof generatedLyricsSchema> & {
  provider: "openai" | "gemini" | "mock";
  promptVersion: string;
  seed: string;
  validation: LyricsValidationResult;
};

export interface LyricsInput {
  occasionType: OccasionType;
  customOccasion?: string;
  recipientName: string;
  preferredNameForm?: string;
  senderName?: string;
  age?: number | null;
  hobbies?: string;
  musicStyle?: MusicStyle;
  mood: SongMood;
  vocalPreference?: "auto" | "male" | "female" | "duet";
  /** Who sings to whom (Polish instruction from the recipient profile). */
  singerPerspective?: string;
  seed?: string;
  previousLyricsSamples?: string[];
  previousTitles?: string[];
}

function seededPick<T>(items: readonly T[], seedHex: string, offset: number): T {
  const slice = seedHex.slice((offset * 4) % 24, ((offset * 4) % 24) + 4) || "0001";
  const idx = parseInt(slice, 16) % items.length;
  return items[idx];
}

export function buildUnifiedFolkPopStyle(params: {
  seedHex: string;
  vocalPreference?: "auto" | "male" | "female" | "duet";
  general?: boolean;
}): { style: string; excludeStyles: string; bpm: number; vocal: string; leadInstrument: string } {
  const bpm = 115 + (parseInt(params.seedHex.slice(0, 4), 16) % 11); // 115-125 BPM
  const leadRoll = parseInt(params.seedHex.slice(4, 8), 16) % 2;
  const leadInstrument = leadRoll === 0 ? "melodic accordion" : "expressive violin and fiddle";

  let vocal = "warm expressive male lead vocals";
  if (params.vocalPreference === "female") {
    vocal = "warm expressive female lead vocals";
  } else if (params.vocalPreference === "duet") {
    vocal = "joyful male and female duet lead vocals";
  } else if (params.vocalPreference === "male") {
    vocal = "warm expressive male lead vocals";
  } else {
    const vRoll = parseInt(params.seedHex.slice(8, 12), 16) % 10; // 40% male, 40% female, 20% duet
    if (vRoll < 4) vocal = "warm expressive male lead vocals";
    else if (vRoll < 8) vocal = "warm expressive female lead vocals";
    else vocal = "joyful male and female duet lead vocals";
  }

  const style = [
    `Upbeat Polish folk-pop with festive traditional folk influences, ${leadInstrument}, acoustic guitar, warm bass, modern pop drums and handclaps.`,
    `${bpm} BPM, major key. Start immediately with the sung chorus and lead vocals. Cold vocal opening, no instrumental introduction. Vocals begin within the first two seconds.`,
    `Catchy ${params.general ? "general-wishes" : 'birthday'} chorus featuring the recipient's name${params.general ? "" : ' and "Sto lat"'}. Crystal-clear Polish pronunciation, ${vocal}, joyful group backing vocals, memorable melodic hooks, nostalgic yet modern sound, festive family-friendly atmosphere, polished studio production, energetic final chorus, clean decisive ending.`,
  ].join(" ");

  const excludeStyles =
    "Instrumental intro, long intro, slow buildup, long instrumental breaks, long outro, spoken introduction, techno, EDM, trap, rap, heavy metal, sad ballad, excessive autotune, robotic vocals.";

  return { style, excludeStyles, bpm, vocal, leadInstrument };
}

function normalizeForNgrams(text: string, recipientName: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/\bsto\s+lat\b/g, " ")
    .replace(new RegExp(recipientName.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? cleaned.split(" ") : [];
}

export function computeNGramSimilarity(
  candidateLyrics: string,
  previousSamples: string[],
  recipientName: string
): number {
  if (previousSamples.length === 0) return 0;
  const words = normalizeForNgrams(candidateLyrics, recipientName);
  if (words.length < 4) return 0;

  const candSet = new Set<string>();
  for (let i = 0; i <= words.length - 3; i++) {
    candSet.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  if (candSet.size === 0) return 0;

  let maxJaccard = 0;
  for (const prev of previousSamples) {
    const pWords = normalizeForNgrams(prev, recipientName);
    if (pWords.length < 4) continue;
    const prevSet = new Set<string>();
    for (let i = 0; i <= pWords.length - 3; i++) {
      prevSet.add(`${pWords[i]} ${pWords[i + 1]} ${pWords[i + 2]}`);
    }
    let inter = 0;
    for (const g of candSet) {
      if (prevSet.has(g)) inter++;
    }
    const union = candSet.size + prevSet.size - inter;
    if (union > 0) {
      maxJaccard = Math.max(maxJaccard, inter / union);
    }
  }
  return Number(maxJaccard.toFixed(3));
}

function parseSections(lyrics: string): Array<{ tag: string; lines: string[] }> {
  const sections: Array<{ tag: string; lines: string[] }> = [];
  let current: { tag: string; lines: string[] } | null = null;

  for (const rawLine of lyrics.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const tagMatch = line.match(/^\[(Chorus|Verse 1|Verse 2|Bridge|Final Chorus|Intro|Outro|Pre-Chorus)\]$/i);
    if (tagMatch) {
      current = { tag: tagMatch[1], lines: [] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }
  return sections;
}

export function validateLyricsStructure(params: {
  lyrics: string;
  recipientName: string;
  preferredNameForm?: string;
  previousLyricsSamples?: string[];
  general?: boolean;
}): Omit<LyricsValidationResult, "attempts"> {
  const errors: string[] = [];
  const sections = parseSections(params.lyrics);

  if (sections.some((s) => /^(Intro|Outro|Pre-Chorus)$/i.test(s.tag))) {
    errors.push("Niedozwolona sekcja [Intro]/[Outro]/[Pre-Chorus] — utwór musi zaczynać się od [Chorus].");
  }

  const tags = sections.map((s) => s.tag.toLowerCase());
  const expectedPrefix = ["chorus", "verse 1", "chorus", "verse 2", "chorus"];
  const hasPrefix = expectedPrefix.every((t, i) => tags[i] === t);
  const tailOk =
    (tags.length === 6 && tags[5] === "final chorus") ||
    (tags.length === 7 && tags[5] === "bridge" && tags[6] === "final chorus");

  if (!hasPrefix || !tailOk) {
    errors.push(
      "Nieprawidłowa kolejność sekcji (wymagane: [Chorus], [Verse 1], [Chorus], [Verse 2], [Chorus], opcjonalnie [Bridge], [Final Chorus])."
    );
  }

  const firstChorus = sections.find((s) => s.tag.toLowerCase() === "chorus");
  if (!firstChorus || firstChorus.lines.length !== 4) {
    errors.push("Pierwszy [Chorus] musi mieć dokładnie 4 wersy.");
  } else {
    const firstLineLower = firstChorus.lines[0].toLowerCase();
    if (!params.general && !firstLineLower.includes("sto lat")) {
      errors.push("Pierwszy wers [Chorus] musi zawierać frazę „Sto lat”.");
    }
    const nameTokens = [
      params.recipientName.trim().toLowerCase(),
      params.preferredNameForm?.trim().toLowerCase(),
    ].filter(Boolean) as string[];
    const stem = params.recipientName.trim().toLowerCase().slice(0, Math.max(3, params.recipientName.trim().length - 1));
    const hasName = nameTokens.some((n) => firstLineLower.includes(n)) || firstLineLower.includes(stem);
    if (!hasName) {
      errors.push("Pierwszy wers [Chorus] musi zawierać imię solenizanta.");
    }
  }

  const choruses = sections
    .filter((s) => s.tag.toLowerCase() === "chorus" || s.tag.toLowerCase() === "final chorus")
    .map((s) => s.lines.join("\n").trim());

  if (choruses.length >= 2 && !choruses.every((c) => c === choruses[0])) {
    errors.push("Wszystkie refreny ([Chorus] i [Final Chorus]) muszą być identyczne.");
  }

  if (!params.general && !params.lyrics.toLowerCase().includes("sto lat")) {
    errors.push("Tekst musi zawierać frazę „Sto lat”.");
  }

  const similarityScore = computeNGramSimilarity(
    params.lyrics,
    params.previousLyricsSamples || [],
    params.preferredNameForm || params.recipientName
  );
  if (similarityScore > 0.45) {
    errors.push(`Zbyt duże podobieństwo do poprzedniego utworu (${similarityScore}).`);
  }

  return {
    ok: errors.length === 0,
    errors,
    similarityScore,
  };
}

function buildScenePrompts(input: LyricsInput): string[] {
  const brand =
    `${GIFT_VISUAL_STYLE} Central composition, stable camera. No people, faces, hands, silhouettes, text or watermarks.`;
  const hobby = input.hobbies ? `, subtle decorative motif inspired by ${input.hobbies}` : "";
  return [
    `An ivory gift box on cream linen; a burgundy bow shifts gently in the window light${hobby}. ${brand}`,
    `Two crystal glasses beside blush roses on a pale stone table, tiny bubbles rising in the glasses${hobby}. ${brand}`,
    `Champagne headphones beside a burgundy rose and an ivory envelope, with a soft reflection on the brushed metal${hobby}. ${brand}`,
  ];
}

function buildMockLyrics(
  cfg: AiConfig,
  input: LyricsInput,
  seed: string,
  folkStyle: ReturnType<typeof buildUnifiedFolkPopStyle>
): GeneratedLyrics {
  const displayName = input.preferredNameForm?.trim() || input.recipientName.trim();
  const general = input.occasionType === "custom" && !input.customOccasion;
  const occasionLabel =
    input.occasionType === "custom"
      ? input.customOccasion || "wyjątkowa okazja"
      : input.occasionType === "imieniny"
        ? "imieniny"
        : "urodziny";

  const agePart = input.age ? ` w ten ${input.age}. piękny dzień` : "";
  const chorus = [
    `${general ? "Dla Ciebie" : "Sto lat"}, ${displayName}, niech gra muzyka głośno dziś!`,
    `Niech szczęście świeci jasno i spełnia każdy dobry sen!`,
    general ? `Niech zdrowie i uśmiech zostaną z Tobą przez lata,` : `Niech zdrowie i uśmiech zostaną z Tobą na sto lat,`,
    `Bo dzisiaj świętuje razem z Tobą cały świat!`,
  ].join("\n");

  const lyrics = [
    `[Chorus]`,
    chorus,
    ``,
    `[Verse 1]`,
    general ? "Niech dziś ta piosenka niesie radość prosto w świat," : `To wyjątkowe ${occasionLabel}${agePart}, niech radość w sercu gra,`,
    `Niech każdy nowy poranek przynosi same dobre dni.`,
    `Akordeon i skrzypce niosą życzeń piękny dźwięk,`,
    `Niech zniknie każdy smutek i codzienny szary cień.`,
    ``,
    `[Chorus]`,
    chorus,
    ``,
    `[Verse 2]`,
    `Wznosimy dziś toasty za marzenia i za czas,`,
    `Co najpiękniejsze chwile zawsze chowa tu dla nas.`,
    `Niech droga będzie prosta, a wokół życzliwy krąg,`,
    `I dużo ciepłych uśmiechów płynących z bliskich rąk.`,
    ``,
    `[Chorus]`,
    chorus,
    ``,
    `[Bridge]`,
    `Za zdrowie i za radość śpiewamy razem w głos,`,
    `Niech pięknie Ci się układa każdy kolejny los!`,
    ``,
    `[Final Chorus]`,
    chorus,
  ].join("\n");

  const validation = validateLyricsStructure({
    lyrics,
    recipientName: input.recipientName,
    preferredNameForm: input.preferredNameForm,
    previousLyricsSamples: input.previousLyricsSamples,
    general,
  });

  const scenePrompts = buildScenePrompts(input);

  return {
    title: general ? `Piosenka dla: ${displayName}` : `Sto lat, ${displayName}!`,
    lyrics,
    theme: seededPick(cfg.lyrics.gemini.mainThemes, seed, 0),
    rhymeScheme: "AABB",
    syllables: 10,
    musicPrompt: folkStyle.style,
    animationPrompt: scenePrompts[0],
    scenePrompts,
    mood: input.mood,
    shortsHooks: general ? [`Wszystkiego dobrego, ${displayName}!`] : [`Sto lat, ${displayName}!`, `Najlepsze życzenia na ${occasionLabel}!`],
    provider: "mock",
    promptVersion: LYRICS_PROMPT_VERSION,
    seed,
    validation: { ...validation, attempts: 1 },
  };
}

/**
 * Generates personalized Polish folk-pop song lyrics starting directly with [Chorus]
 * using Gemini API, validates structure/name/refrain/similarity (up to 3 attempts),
 * and returns unified StoLatCi.pl production prompts.
 */
export async function generateSongLyrics(cfg: AiConfig, input: LyricsInput): Promise<GeneratedLyrics> {
  const seed =
    input.seed ||
    createHash("sha256")
      .update(`${input.recipientName}:${input.occasionType}:${Date.now()}:${Math.random()}`)
      .digest("hex")
      .slice(0, 16);

  const folkStyle = buildUnifiedFolkPopStyle({
    seedHex: seed,
    vocalPreference: input.vocalPreference,
    general: input.occasionType === "custom" && !input.customOccasion,
  });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "replace_me") {
    return buildMockLyrics(cfg, input, seed, folkStyle);
  }

  const ai = new GoogleGenAI({ apiKey });
  const g = cfg.lyrics.gemini;
  const mainTheme = seededPick(g.mainThemes, seed, 1);
  const subThemes = [seededPick(g.subThemes, seed, 2), seededPick(g.subThemes, seed, 3)];
  const character = seededPick(g.characters, seed, 4);
  const rhymeScheme = seededPick(g.rhymeSchemes, seed, 5);
  const syllables = seededPick(g.syllableTargets, seed, 6);

  const safePayload = JSON.stringify({
    occasionType: input.occasionType,
    customOccasion: input.customOccasion ?? null,
    recipientName: input.recipientName,
    preferredNameForm: input.preferredNameForm ?? null,
    dedication: input.senderName ?? null,
    age: input.age ?? null,
    publicDetails: input.hobbies ?? null,
    mood: input.mood,
    singerPerspective: input.singerPerspective ?? null,
    seed,
    mainTheme,
    subThemes,
    character,
    rhymeScheme,
    syllables,
  });

  const general = input.occasionType === "custom" && !input.customOccasion;
  const systemInstruction = [
    g.intro,
    general ? g.noOccasion : "",
    g.dataOnly,
    g.structure,
    general ? g.chorusGeneral : g.chorusBirthday,
    ...g.sections,
    fill(g.meter, { syllables, rhymeScheme }),
    fill(g.themes, { mainTheme, subThemes: subThemes.join(", "), character }),
    input.singerPerspective ? fill(g.perspective, { perspective: input.singerPerspective }) : "",
    g.dedication,
    g.quality,
    g.exclusions,
    g.output,
  ].filter(Boolean).join(" ");

  const scenePrompts = buildScenePrompts(input);
  let lastResult: GeneratedLyrics | null = null;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const model = cfg.models.geminiText;
      const retryHint =
        attempt > 1 && lastResult ? fill(g.retry, { errors: lastResult.validation.errors.join(" ") }) : "";

      const response = await ai.models.generateContent({
        model,
        contents: fill(g.contents, { data: safePayload, retry: retryHint }),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingBudget: 256 },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              lyrics: { type: Type.STRING },
              theme: { type: Type.STRING },
              rhymeScheme: { type: Type.STRING },
              syllables: { type: Type.INTEGER },
            },
            required: ["title", "lyrics", "theme", "rhymeScheme", "syllables"],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) continue;

      const parsed = geminiLyricsPayloadSchema.parse(JSON.parse(rawText));
      const validation = validateLyricsStructure({
        lyrics: parsed.lyrics,
        recipientName: input.recipientName,
        preferredNameForm: input.preferredNameForm,
        previousLyricsSamples: input.previousLyricsSamples,
        general: input.occasionType === "custom" && !input.customOccasion,
      });

      lastResult = {
        ...parsed,
        musicPrompt: folkStyle.style,
        animationPrompt: scenePrompts[0],
        scenePrompts,
        mood: input.mood,
        shortsHooks: [
          `Sto lat, ${input.preferredNameForm || input.recipientName}!`,
          "Muzyczne życzenia od StoLatCi.pl",
        ],
        provider: "gemini",
        promptVersion: LYRICS_PROMPT_VERSION,
        seed,
        validation: { ...validation, attempts: attempt },
      };

      if (validation.ok) {
        return lastResult;
      }
    } catch (error) {
      console.error(`[LyricsService] Attempt ${attempt} failed:`, error);
    }
  }

  return lastResult ?? buildMockLyrics(cfg, input, seed, folkStyle);
}
