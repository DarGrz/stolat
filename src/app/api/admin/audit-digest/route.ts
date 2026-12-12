import { NextResponse } from "next/server";
import { sendDailyDigest } from "@/lib/admin/audit";

/** The daily summary of the admin log, e-mailed to ADMIN_EMAILS. Called once a day by the runner (CRON_SECRET). */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await sendDailyDigest());
}
