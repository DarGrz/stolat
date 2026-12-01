import { NextResponse } from "next/server";
import { getAiConfigVersion } from "@/lib/ai-config/store";
import { errorResponse, requireAdmin } from "@/lib/ai-config/admin-guard";

export const runtime = "nodejs";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Nieprawidłowy identyfikator." }, { status: 400 });
  try {
    return NextResponse.json({ version: await getAiConfigVersion(id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, 404);
  }
}
