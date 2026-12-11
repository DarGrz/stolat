import { NextResponse } from "next/server";
import { DEFAULT_FORM_OPTIONS, getFormOptions } from "@/lib/form-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gift tiles the order form offers now ("Postacie", "Niespodzianka"). */
export async function GET() {
  const options = await getFormOptions().catch(() => DEFAULT_FORM_OPTIONS);
  return NextResponse.json(options, { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" } });
}
