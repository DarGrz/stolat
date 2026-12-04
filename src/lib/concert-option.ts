import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * The paid "Koncert Życzeń" option in the order form: "open"; "paused" (too many songs waiting:
 * the option shows grey, "chwilowo za dużo zgłoszeń"); "hidden" (not offered at all).
 * While the live stream is off (no streamer heartbeat for 2 minutes) the option is hidden too.
 */
export const CONCERT_OPTION_MODES = ["open", "paused", "hidden"] as const;
export type ConcertOptionMode = (typeof CONCERT_OPTION_MODES)[number];

const KEY = "concert_option";
const TTL_MS = 15_000;
/** The streamer reports every 5 s: this long without it means the stream is off. */
export const STREAM_OFF_AFTER_MS = 2 * 60 * 1000;

/** The mode the form gets: the admin's choice, or "hidden" while the stream is off. */
export function effectiveConcertMode(mode: ConcertOptionMode, heartbeatAt: string | null, now = Date.now()): ConcertOptionMode {
  if (mode === "hidden") return mode;
  const beat = heartbeatAt ? Date.parse(heartbeatAt) : NaN;
  return Number.isFinite(beat) && now - beat < STREAM_OFF_AFTER_MS ? mode : "hidden";
}
let cached: { mode: ConcertOptionMode; at: number } | null = null;
let offered: { mode: ConcertOptionMode; at: number } | null = null;

/** What the order form offers now (cached 15 s per server): the admin's mode, hidden while the stream is off. */
export async function getOfferedConcertMode(): Promise<ConcertOptionMode> {
  if (offered && Date.now() - offered.at < TTL_MS) return offered.mode;
  const mode = await getConcertOptionMode();
  const db = getSupabaseAdmin();
  let heartbeatAt: string | null = null;
  if (db) {
    const { data } = await db.from("concert_control").select("heartbeat_at").eq("id", 1).maybeSingle();
    heartbeatAt = (data as { heartbeat_at?: string | null } | null)?.heartbeat_at ?? null;
  }
  const result = effectiveConcertMode(mode, heartbeatAt);
  offered = { mode: result, at: Date.now() };
  return result;
}
/** The admin's mode (cached 15 s per server); "open" when unset or the table is missing. */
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
