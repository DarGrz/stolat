import { NextResponse } from "next/server";
import { concertUnauthorized } from "@/lib/concert-auth";
import { nextConcertSong } from "@/lib/concert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The streamer's next song (recorded as played). 204 when there is nothing to play. */
export async function POST(request: Request) {
  const denied = concertUnauthorized(request);
  if (denied) return denied;
  try {
    const song = await nextConcertSong();
    return song ? NextResponse.json(song) : new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[concert] next:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd koncertu" }, { status: 500 });
  }
}
