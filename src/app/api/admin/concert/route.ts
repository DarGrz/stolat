import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { CONCERT_TIMER_MAX_HOURS, requestConcertSkip, setConcertExcluded, setConcertPaused, setConcertTimer } from "@/lib/concert";
import { CONCERT_OPTION_MODES, setConcertOptionMode } from "@/lib/concert-option";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("pause"), paused: z.boolean() }),
  z.object({ action: z.literal("timer"), hours: z.number().int().min(1).max(CONCERT_TIMER_MAX_HOURS).nullable() }),
  z.object({ action: z.literal("option"), mode: z.enum(CONCERT_OPTION_MODES) }),
  z.object({ action: z.literal("exclude"), orderId: z.string().uuid(), excluded: z.boolean() }),
]);

/** Admin controls of the concert: skip, pause or resume, the switch-off timer, the order form option, take a film off (or back on). */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    if (parsed.data.action === "skip") await requestConcertSkip();
    else if (parsed.data.action === "pause") await setConcertPaused(parsed.data.paused);
    else if (parsed.data.action === "timer") await setConcertTimer(parsed.data.hours);
    else if (parsed.data.action === "option") await setConcertOptionMode(parsed.data.mode);
    else await setConcertExcluded(parsed.data.orderId, parsed.data.excluded);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd koncertu" }, { status: 500 });
  }
}
