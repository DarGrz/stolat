import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { setNamedaySettings } from "@/lib/nameday-posts";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enabled"), enabled: z.boolean() }),
  z.object({ action: z.literal("prepare") }),
]);

/** "Dziś imieniny": switch the daily posts on or off, or ask the runner to make today's cards now. */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    if (parsed.data.action === "enabled") await setNamedaySettings({ enabled: parsed.data.enabled });
    else await setNamedaySettings({ prepareRequestedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd zapisu" }, { status: 500 });
  }
}
