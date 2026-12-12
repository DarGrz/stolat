/**
 * Limits of an admin session: at most 12 hours from the password login (then log in again),
 * and sessions ended by "To nie ja" (their ids in site_settings "admin_revoked_sessions").
 * The access token itself is checked by Supabase (getUser) before these claims are read.
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const ADMIN_SESSION_MAX_HOURS = 12;
const REVOKED_KEY = "admin_revoked_sessions";
const REVOKED_KEEP = 200;
const TTL_MS = 15_000;

export interface AdminClaims {
  sessionId: string | null;
  /** When the password was entered (seconds since 1970), from the token's "amr". */
  authTime: number | null;
}

/** The claims of a Supabase access token (no signature check: getUser already did it). */
export function readAdminClaims(token: string): AdminClaims {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
      session_id?: string; amr?: Array<{ method?: string; timestamp?: number }>; iat?: number;
    };
    const times = (payload.amr ?? []).map((a) => a.timestamp).filter((t): t is number => typeof t === "number");
    return { sessionId: typeof payload.session_id === "string" ? payload.session_id : null, authTime: times.length ? Math.min(...times) : null };
  } catch {
    return { sessionId: null, authTime: null };
  }
}

/** Too old: more than 12 h since the password login (unknown login time passes). */
export function sessionTooOld(claims: AdminClaims, nowMs = Date.now()): boolean {
  return claims.authTime !== null && nowMs - claims.authTime * 1000 > ADMIN_SESSION_MAX_HOURS * 3600_000;
}

let cached: { ids: Set<string>; at: number } | null = null;

export async function revokedSessions(): Promise<Set<string>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.ids;
  const db = getSupabaseAdmin();
  let ids = new Set<string>();
  if (db) {
    const { data, error } = await db.from("site_settings").select("value").eq("key", REVOKED_KEY).maybeSingle();
    if (!error && Array.isArray((data?.value as { ids?: unknown })?.ids)) ids = new Set(((data!.value as { ids: unknown[] }).ids).filter((x): x is string => typeof x === "string"));
  }
  cached = { ids, at: Date.now() };
  return ids;
}

export async function revokeSession(sessionId: string): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Brak bazy danych.");
  cached = null;
  const ids = [...(await revokedSessions())].filter((id) => id !== sessionId);
  ids.push(sessionId);
  const { error } = await db.from("site_settings").upsert({ key: REVOKED_KEY, value: { ids: ids.slice(-REVOKED_KEEP) }, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  cached = null;
}
