import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { conversionRows, conversionsCsv } from "@/lib/google-conversions";

export const runtime = "nodejs";

/**
 * CSV of paid orders for Google Ads (Goals → Conversions → Uploads):
 * ?days=7 (1–90, default 7), ?name=<conversion action name> (default "Zakup").
 */
export async function GET(request: NextRequest) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  const days = Math.min(90, Math.max(1, Number(request.nextUrl.searchParams.get("days")) || 7));
  const name = (request.nextUrl.searchParams.get("name") || "Zakup").trim().slice(0, 100);
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await conversionRows(await orderStore.listPaidSinceAsync(since));
  return new NextResponse(conversionsCsv(rows, name), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="konwersje-google-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
