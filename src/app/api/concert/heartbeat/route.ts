import { NextResponse } from "next/server";
import { z } from "zod";
import { concertUnauthorized } from "@/lib/concert-auth";
import { concertHeartbeat } from "@/lib/concert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The streamer says it is alive (every few seconds) and learns whether to skip the song or pause. */
export async function POST(request: Request) {
  const denied = concertUnauthorized(request);
  if (denied) return denied;
  try {
    const body = z.object({ playing: z.object({ orderId: z.string().uuid(), since: z.string().datetime() }).nullish() })
      .safeParse(await request.json().catch(() => ({})));
    return NextResponse.json(await concertHeartbeat(body.success ? body.data.playing : null));
  } catch (error) {
    console.error("[concert] heartbeat:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd koncertu" }, { status: 500 });
  }
}
