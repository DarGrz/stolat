import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * The paid "Koncert Życzeń" option in the order form: "open"; "paused" (too many songs waiting:
 * the option shows grey, "chwilowo za dużo zgłoszeń"); "hidden" (not offered at all).
 */
export const CONCERT_OPTION_MODES = ["open", "paused", "hidden"] as const;
export type ConcertOptionMode = (typeof CONCERT_OPTION_MODES)[number];

const KEY = "concert_option";
const TTL_MS = 15_000;
let cached: { mode: ConcertOptionMode; at: number } | null = null;

/** The current mode (cached 15 s per server); "open" when unset or the table is missing. */
export async function getConcertOptionMode(): Promise<ConcertOptionMode> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.mode;
  const db = getSupabaseAdmin();
  let mode: ConcertOptionMode = "open";
  if (db) {
    const { data, error } = await db.from("site_settings").select("value").eq("key", KEY).maybeSingle();
    const value = (data as { value?: unknown } | null)?.value;
    if (!error && CONCERT_OPTION_MODES.includes(value as ConcertOptionMode)) mode = value as ConcertOptionMode;
  }
  cached = { mode, at: Date.now() };
  return mode;
}

export async function setConcertOptionMode(mode: ConcertOptionMode): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Brak konfiguracji bazy danych.");
  const { error } = await db.from("site_settings").upsert({ key: KEY, value: mode, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać: ${error.message} — czy migracja 0016_site_settings.sql jest uruchomiona?`);
  cached = { mode, at: Date.now() };
}
