import { getOpenAI } from "@/services/openai/openai-service";
import { findProfanity } from "@/lib/moderation/profanity";

/**
 * Content checks for what may end up in a song or on our public channels: the Polish word
 * list (instant, offline) plus the OpenAI moderation API (free) for sexual, hateful,
 * threatening and self-harm content. The API is best effort: when it is unreachable only
 * the word list decides, so orders are never blocked by an outage.
 */

const BLOCKING = [
  "sexual", "sexual/minors", "hate", "hate/threatening", "harassment/threatening",
  "self-harm", "self-harm/intent", "self-harm/instructions", "violence/graphic",
] as const;

export interface ModerationResult {
  ok: boolean;
  /** Short reason for the admin panel / logs (offending words or categories). */
  reason?: string;
}

async function moderationApi(texts: string[]): Promise<string[]> {
  const client = getOpenAI();
  if (!client || !texts.length) return [];
  try {
    const res = await client.moderations.create({ model: "omni-moderation-latest", input: texts });
    const flagged = new Set<string>();
    for (const r of res.results) {
      const categories = r.categories as unknown as Record<string, boolean>;
      for (const c of BLOCKING) if (categories[c]) flagged.add(c);
    }
    return [...flagged];
  } catch (err) {
    console.error("[moderation] API unavailable, word list only:", err instanceof Error ? err.message : err);
    return [];
  }
}

/** Checks named texts (e.g. form fields); reports the first offending field by its label. */
export async function moderateFields(fields: Record<string, string | undefined | null>): Promise<ModerationResult & { field?: string }> {
  const entries = Object.entries(fields).filter((e): e is [string, string] => Boolean(e[1]?.trim()));
  for (const [label, value] of entries) {
    const words = findProfanity(value);
    if (words.length) return { ok: false, field: label, reason: `wulgaryzmy: ${words.join(", ")}` };
  }
  const categories = await moderationApi(entries.map(([, v]) => v));
  if (categories.length) return { ok: false, reason: `moderacja: ${categories.join(", ")}` };
  return { ok: true };
}

/** Checks one text (e.g. finished lyrics). */
export async function moderateText(text: string | undefined | null): Promise<ModerationResult> {
  return moderateFields({ tekst: text });
}
