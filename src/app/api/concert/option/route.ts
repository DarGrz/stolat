import { NextResponse } from "next/server";
import { getOfferedConcertMode } from "@/lib/concert-option";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the order form offers the paid "Koncert Życzeń" option now (open, paused or hidden; hidden while the live stream is off). */
export async function GET() {
  const mode = await getOfferedConcertMode().catch(() => "hidden" as const);
  return NextResponse.json({ mode }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" } });
}
