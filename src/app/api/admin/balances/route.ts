import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { readBalances } from "@/lib/admin/balances";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Credits and money left with our providers, for the admin panel. */
export async function GET() {
  if (!(await getAuthenticatedAdminUser())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }
  return NextResponse.json({ balances: await readBalances() }, { headers: { "Cache-Control": "no-store" } });
}
