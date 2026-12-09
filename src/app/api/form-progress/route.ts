import { NextResponse } from "next/server";
import { z } from "zod";
import { APP_CONFIG } from "@/lib/config";
import { FORM_STEPS, recordFormStep } from "@/lib/form-progress";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  id: z.string().uuid(),
  step: z.number().int().min(0).max(FORM_STEPS.length - 1),
  entry: z.object({
    search: z.string().max(500).optional(),
    referrer: z.string().max(500).optional(),
    landing: z.string().max(120).optional(),
  }).optional().catch(undefined),
});

/** The order form reached a step (lib/form-progress), for the admin "Odwiedziny" tab. */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!rateLimit(`form:${ip}`, 60, 60_000).ok) return new NextResponse(null, { status: 204 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 204 });
  const { id, step, entry } = parsed.data;
  await recordFormStep(id, step, entry, ip === "unknown" ? undefined : ip, request.headers.get("user-agent") ?? undefined, new URL(APP_CONFIG.siteUrl).hostname);
  return new NextResponse(null, { status: 204 });
}
