import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { setNamedaySettings } from "@/lib/nameday-posts";
import { ADS_MAX_BUDGET_PLN, ADS_MIN_BUDGET_PLN, setNamedayAdsSettings } from "@/lib/nameday-posts/ads";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enabled"), enabled: z.boolean() }),
  z.object({ action: z.literal("prepare") }),
  z.object({ action: z.literal("ads"), enabled: z.boolean(), budget: z.number().int().min(ADS_MIN_BUDGET_PLN).max(ADS_MAX_BUDGET_PLN) }),
]);

/** "Dziś imieniny": switch the daily posts or the paid ads (with their daily budget), or ask the runner to make today's cards now. */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    const d = parsed.data;
    if (d.action === "enabled") await setNamedaySettings({ enabled: d.enabled });
    else if (d.action === "ads") await setNamedayAdsSettings({ enabled: d.enabled, budget: d.budget, error: null, errorAt: null });
    else await setNamedaySettings({ prepareRequestedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd zapisu" }, { status: 500 });
  }
}
