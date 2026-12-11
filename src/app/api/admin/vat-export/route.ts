import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { vatExportCsv, warsawMidnight } from "@/lib/market/export";
import { loadStatsOrders } from "@/lib/market/stats";
import { getMarketSettings } from "@/lib/market/store";

export const runtime = "nodejs";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Sales register for the accountant: ?od=2026-12-01&do=2027-01-01 (payment date, end exclusive;
 * default: this year so far). CSV for Polish Excel.
 */
export async function GET(request: NextRequest) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const year = new Date().getUTCFullYear();
  const od = DAY.test(params.get("od") ?? "") ? params.get("od")! : `${year}-01-01`;
  const doDay = DAY.test(params.get("do") ?? "") ? params.get("do")! : `${year + 1}-01-01`;
  const from = warsawMidnight(od);
  const to = warsawMidnight(doDay);
  if (from >= to) return NextResponse.json({ error: "Data „od” musi być przed „do”." }, { status: 400 });
  // Orders placed up to 3 days before the range may be paid inside it.
  const { orders, error } = await loadStatsOrders(new Date(Date.parse(from) - 3 * 86_400_000).toISOString());
  if (error) return NextResponse.json({ error }, { status: 503 });
  const settings = await getMarketSettings();
  return new NextResponse(vatExportCsv(orders, settings.manualSales, from, to), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sprzedaz-vat-${od}-${doDay}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
