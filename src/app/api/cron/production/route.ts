import { NextResponse } from "next/server";
import { kickAllActiveProductions, retryYouTubeUploads } from "@/workflows/production/pipeline";

export const runtime = "nodejs";
// A YouTube re-upload can take a while.
export const maxDuration = 300;

/**
 * Watchdog: re-triggers every unfinished production and re-publishes videos whose
 * YouTube upload failed (daily upload limit). Called by Vercel Cron (vercel.json) and
 * optionally by an external cron every few minutes with `Authorization: Bearer CRON_SECRET`.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const kicked = await kickAllActiveProductions();
  const youtube = await retryYouTubeUploads();
  return NextResponse.json({ kicked, youtube });
}
