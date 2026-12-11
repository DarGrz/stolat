import { NextResponse } from "next/server";
import { z } from "zod";
import { APP_CONFIG } from "@/lib/config";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { recordVisit } from "@/lib/visits";
import { requestCountry } from "@/lib/market/country";

export const runtime = "nodejs";

const schema = z.object({
  search: z.string().max(500).optional(),
  referrer: z.string().max(500).optional(),
  landing: z.string().max(120).optional(),
});

/** One visit to the site (sent once by the first page), for the admin "Odwiedziny" tab. */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!rateLimit(`visit:${ip}`, 20, 60_000).ok) return new NextResponse(null, { status: 204 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 204 });
  await recordVisit(parsed.data, ip === "unknown" ? undefined : ip, request.headers.get("user-agent") ?? undefined, new URL(APP_CONFIG.siteUrl).hostname, requestCountry(request));
  return new NextResponse(null, { status: 204 });
}
