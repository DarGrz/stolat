import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { requestConcertSkip, setConcertExcluded, setConcertPaused } from "@/lib/concert";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("pause"), paused: z.boolean() }),
  z.object({ action: z.literal("exclude"), orderId: z.string().uuid(), excluded: z.boolean() }),
]);

/** Admin controls of the concert: skip the current song, pause or resume, take a film off (or back on). */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    if (parsed.data.action === "skip") await requestConcertSkip();
    else if (parsed.data.action === "pause") await setConcertPaused(parsed.data.paused);
    else await setConcertExcluded(parsed.data.orderId, parsed.data.excluded);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd koncertu" }, { status: 500 });
  }
}
