import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { MAX_SERIES_NAMES, addSeries, parseSeriesNames, parseSeriesTimes, removePlanned } from "@/lib/film-series";

export const runtime = "nodejs";

const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("plan"),
    names: z.string().max(20_000),
    times: z.string().max(200),
    startDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę startu."),
    occasion: z.enum(["urodziny", "imieniny"]),
  }),
  z.object({ action: z.literal("remove"), id: z.string().uuid().optional() }),
]);

/** Plans films of the series, or removes planned ones (one, or all not started yet). */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Nieprawidłowe żądanie." }, { status: 400 });
  const input = parsed.data;
  try {
    if (input.action === "remove") {
      await removePlanned(input.id);
      return NextResponse.json({ ok: true });
    }
    const names = parseSeriesNames(input.names);
    const times = parseSeriesTimes(input.times);
    if (!names.length) return NextResponse.json({ error: "Wpisz co najmniej jedno imię." }, { status: 400 });
    if (names.length > MAX_SERIES_NAMES) return NextResponse.json({ error: `Najwyżej ${MAX_SERIES_NAMES} imion naraz.` }, { status: 400 });
    if (!times.length) return NextResponse.json({ error: "Podaj godziny, np. 9:00, 13:00, 18:00." }, { status: 400 });
    if (times.length > 10) return NextResponse.json({ error: "Najwyżej 10 filmów dziennie (limit YouTube)." }, { status: 400 });
    const planned = await addSeries(names, times, input.startDay, input.occasion);
    return NextResponse.json({ ok: true, planned: planned.length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd serii filmów" }, { status: 500 });
  }
}
