import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

export const ADMIN_COOKIE_NAME = "slc_admin_token";
/** Supabase refresh token: renews the hour-long admin session (sent only to the refresh route). */
export const ADMIN_REFRESH_COOKIE_NAME = "slc_admin_refresh";
export const ADMIN_REFRESH_PATH = "/api/admin/refresh";
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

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

  return data.user;
}
