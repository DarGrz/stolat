import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { classifyAdminRequest, notifyUrgent, recordAdminEvent, requestInfo } from "@/lib/admin/audit";
import { ADMIN_METHOD_HEADER, ADMIN_PATH_HEADER } from "@/lib/admin/request-headers";
import { ADMIN_SESSION_MAX_HOURS, readAdminClaims, revokedSessions, sessionTooOld } from "@/lib/admin/sessions";
import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

export const ADMIN_COOKIE_NAME = "slc_admin_token";
/** Supabase refresh token: renews the hour-long admin session (sent only to the refresh route). */
export const ADMIN_REFRESH_COOKIE_NAME = "slc_admin_refresh";
export const ADMIN_REFRESH_PATH = "/api/admin/refresh";
/** The refresh cookie lives as long as a session may: 12 h from the login (it was 30 days). */
const REFRESH_MAX_AGE = ADMIN_SESSION_MAX_HOURS * 60 * 60;


type CookieTarget = { cookies: { set: (name: string, value: string, options: Record<string, unknown>) => unknown } };

/** Sets (or, with no session, clears) both admin cookies on a response. */
export function setAdminSessionCookies(res: CookieTarget, session: { access_token: string; refresh_token: string; expires_in?: number } | null) {
  const secure = process.env.NODE_ENV === "production";
  res.cookies.set(ADMIN_COOKIE_NAME, session?.access_token ?? "", {
    httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: session ? session.expires_in || 3600 : 0,
  });
  res.cookies.set(ADMIN_REFRESH_COOKIE_NAME, session?.refresh_token ?? "", {
    httpOnly: true, sameSite: "strict", secure, path: ADMIN_REFRESH_PATH, maxAge: session ? REFRESH_MAX_AGE : 0,
  });
}

export function isAllowedAdminEmail(email?: string | null): boolean {
  const allowList = process.env.ADMIN_EMAILS;
  if (!allowList || !allowList.trim()) {
    // Fail closed: without an explicit allow-list nobody is an admin.
    console.error("[admin-auth] ADMIN_EMAILS is not set — admin access denied.");
    return false;
  }
  if (!email) return false;
  const allowed = allowList
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

export function getSupabasePublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthenticatedAdminUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const supabase = getSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;

  if (!isAllowedAdminEmail(data.user.email)) {
    return null;
  }

  // At most 12 h from the password login, and not a session ended with "To nie ja".
  const claims = readAdminClaims(token);
  if (sessionTooOld(claims)) return null;
  if (claims.sessionId && (await revokedSessions()).has(claims.sessionId)) return null;

  await logAdminRequest(data.user.email ?? null);
  return data.user;
}

/** Each admin request is logged once: changes and downloads (classifyAdminRequest), after the response. */
const logged = new WeakSet<object>();
async function logAdminRequest(email: string | null) {
  const h = await headers();
  if (logged.has(h)) return;
  logged.add(h);
  const kind = classifyAdminRequest(h.get(ADMIN_METHOD_HEADER) ?? "GET", h.get(ADMIN_PATH_HEADER) ?? "");
  if (!kind) return;
  const event = { kind: kind.kind, action: kind.action, target: kind.target, adminEmail: email, ...requestInfo(h) };
  after(async () => {
    await recordAdminEvent(event);
    if (kind.urgent) await notifyUrgent(event);
  });
}
