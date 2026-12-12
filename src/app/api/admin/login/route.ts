import { NextRequest, NextResponse } from "next/server";
import {
  getSupabasePublicClient,
  isAllowedAdminEmail,
  setAdminSessionCookies,
} from "@/lib/admin-auth";
import { after } from "next/server";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import {
  failedLoginsSince, LOGIN_FAILS_ALERT, LOGIN_FAILS_LIMIT, LOGIN_FAILS_WINDOW_MIN,
  notifyFailedLogins, notifyLogin, recordAdminEvent, requestInfo,
} from "@/lib/admin/audit";
import { readAdminClaims } from "@/lib/admin/sessions";

export async function POST(req: NextRequest) {
  const limit = rateLimit(`admin-login:${getClientIp(req)}`, 5, 15 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Zbyt wiele prób logowania. Spróbuj ponownie później." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let body: { email?: string; password?: string } = {};
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Nieprawidłowy JSON." }, { status: 400 });
  }

  // The same limit for every server: failed logins from this IP in the log (the in-memory one above is per server).
  const where = requestInfo(req.headers);
  const failed = await failedLoginsSince(where.ip, LOGIN_FAILS_WINDOW_MIN);
  if (failed !== null && failed >= LOGIN_FAILS_LIMIT) {
    return NextResponse.json(
      { error: "Zbyt wiele prób logowania. Spróbuj ponownie później." },
      { status: 429, headers: { "Retry-After": String(LOGIN_FAILS_WINDOW_MIN * 60) } }
    );
  }
  const loginFailed = (typedEmail: string | undefined, reason: string) => after(async () => {
    const event = { kind: "login_failed" as const, action: reason, adminEmail: typedEmail ?? null, ...where };
    await recordAdminEvent(event);
    const count = await failedLoginsSince(where.ip, LOGIN_FAILS_WINDOW_MIN);
    if (count === LOGIN_FAILS_ALERT) await notifyFailedLogins(event, count);
  });

  const email = body.email?.trim();
  const password = body.password;
  if (!email || !password) {
    return NextResponse.json({ error: "Podaj e-mail i hasło." }, { status: 400 });
  }

  const supabase = getSupabasePublicClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Brak konfiguracji Supabase (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY)." },
      { status: 500 }
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    loginFailed(email, "złe hasło");
    return NextResponse.json(
      { error: "Nieprawidłowy e-mail lub hasło." },
      { status: 401 }
    );
  }

  if (!isAllowedAdminEmail(data.user.email)) {
    loginFailed(email, "konto bez uprawnień");
    return NextResponse.json(
      { error: "To konto nie ma uprawnień administratora." },
      { status: 403 }
    );
  }

  const sessionId = readAdminClaims(data.session.access_token).sessionId;
  const loginEvent = { kind: "login" as const, action: "logowanie hasłem", adminEmail: data.user.email ?? null, target: sessionId, ...where };
  after(async () => {
    await recordAdminEvent(loginEvent);
    await notifyLogin({ ...loginEvent, sessionId });
  });
  const res = NextResponse.json({ ok: true, email: data.user.email });
  setAdminSessionCookies(res, data.session);
  return res;
}
