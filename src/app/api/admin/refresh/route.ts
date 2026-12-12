import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_REFRESH_COOKIE_NAME,
  getSupabasePublicClient,
  isAllowedAdminEmail,
  setAdminSessionCookies,
} from "@/lib/admin-auth";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { readAdminClaims, revokedSessions, sessionTooOld } from "@/lib/admin/sessions";

export const runtime = "nodejs";

/**
 * Renews the admin session (an access token valid for about an hour) with the refresh token
 * from login, so the panel and the Mac app stay signed in. Fails: both cookies are cleared.
 */
export async function POST(req: NextRequest) {
  const limit = rateLimit(`admin-refresh:${getClientIp(req)}`, 30, 15 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Zbyt wiele prób." }, { status: 429 });
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE_NAME)?.value;
  if (!refreshToken) return NextResponse.json({ error: "Brak sesji." }, { status: 401 });
  const supabase = getSupabasePublicClient();
  if (!supabase) return NextResponse.json({ error: "Brak konfiguracji Supabase." }, { status: 500 });

  const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
  // Not past 12 h from the password login, and not a session ended with "To nie ja".
  const claims = data.session ? readAdminClaims(data.session.access_token) : null;
  const ended = !claims || sessionTooOld(claims) || (claims.sessionId !== null && (await revokedSessions()).has(claims.sessionId));
  if (error || !data.session || !isAllowedAdminEmail(data.user?.email) || ended) {
    const res = NextResponse.json({ error: "Sesja wygasła. Zaloguj się ponownie." }, { status: 401 });
    setAdminSessionCookies(res, null);
    return res;
  }
  const res = NextResponse.json({ ok: true });
  setAdminSessionCookies(res, data.session);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
