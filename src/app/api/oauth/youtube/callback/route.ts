import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { exchangeYouTubeCode } from "@/services/youtube/youtube-service";
import { encryptSecret } from "@/lib/security/crypto";

export async function GET(request: Request) {
  // Connecting a YouTube account is for the shop owner only.
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.json({ error: `YouTube OAuth error: ${error}` }, { status: 400 });
  }

  if (!code) {
    return NextResponse.json({ error: "Brak parametru code." }, { status: 400 });
  }

  try {
    const tokens = await exchangeYouTubeCode(code);
    const encryptedRefresh = tokens.refresh_token
      ? encryptSecret(tokens.refresh_token)
      : null;

    // Never return raw tokens to the browser
    return NextResponse.json({
      connected: true,
      hasRefreshToken: Boolean(encryptedRefresh),
      expiryDate: tokens.expiry_date ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Błąd wymiany tokenu OAuth YouTube.",
      },
      { status: 500 }
    );
  }
}
