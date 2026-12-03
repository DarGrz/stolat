import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { randomBytes } from "crypto";
import { getYouTubeAuthUrl } from "@/services/youtube/youtube-service";

export async function GET() {
  // Connecting a YouTube account is for the shop owner only.
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  const state = randomBytes(16).toString("hex");
  const authUrl = getYouTubeAuthUrl(state);

  if (!authUrl) {
    return NextResponse.json(
      {
        error: "YouTube OAuth nie jest skonfigurowany (brak YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET).",
      },
      { status: 503 }
    );
  }

  return NextResponse.redirect(authUrl);
}
