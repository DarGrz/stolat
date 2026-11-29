import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getYouTubeAuthUrl } from "@/services/youtube/youtube-service";

export async function GET() {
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
