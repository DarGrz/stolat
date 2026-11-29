import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  getSupabasePublicClient,
  isAllowedAdminEmail,
} from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string } = {};
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Nieprawidłowy JSON." }, { status: 400 });
  }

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
    return NextResponse.json(
      { error: "Nieprawidłowy e-mail lub hasło." },
      { status: 401 }
    );
  }

  if (!isAllowedAdminEmail(data.user.email)) {
    return NextResponse.json(
      { error: "To konto nie ma uprawnień administratora." },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ ok: true, email: data.user.email });
  res.cookies.set(ADMIN_COOKIE_NAME, data.session.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: data.session.expires_in || 3600,
  });
  return res;
}
