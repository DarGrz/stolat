import { NextResponse } from "next/server";
import { kickAllActiveProductions } from "@/workflows/production/pipeline";

export const runtime = "nodejs";

/**
 * Watchdog: re-triggers every unfinished production (music that finished without a
 * callback, crashed steps). Call every few minutes with `Authorization: Bearer CRON_SECRET`.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const count = await kickAllActiveProductions();
  return NextResponse.json({ kicked: count });
}
