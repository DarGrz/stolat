import { NextResponse } from "next/server";
import { checkBounces } from "@/lib/email-bounces-reader";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Reads the bounces of our e-mails from the mailbox (every 15 min from the runner, CRON_SECRET). */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await checkBounces());
}
