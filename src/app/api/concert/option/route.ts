import { NextResponse } from "next/server";
import { getConcertOptionMode } from "@/lib/concert-option";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the order form offers the paid "Koncert Życzeń" option now (open, paused or hidden). */
export async function GET() {
  const mode = await getConcertOptionMode().catch(() => "open" as const);
  return NextResponse.json({ mode }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" } });
}
