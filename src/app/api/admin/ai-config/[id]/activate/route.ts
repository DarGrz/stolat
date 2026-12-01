import { NextResponse } from "next/server";
import { z } from "zod";
import { activateAiConfigVersion, getAiConfigVersion } from "@/lib/ai-config/store";
import { errorResponse, requireAdmin } from "@/lib/ai-config/admin-guard";

export const runtime = "nodejs";

const bodySchema = z.object({ confirmVersion: z.number().int().positive() });

/**
 * Activates a version for new productions. Guarded against accidents: the admin must type
 * the version number, and the stored configuration is validated again before the switch.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Nieprawidłowy identyfikator." }, { status: 400 });
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Wpisz numer aktywowanej wersji." }, { status: 400 });
  try {
    const version = await getAiConfigVersion(id);
    if (version.version !== body.data.confirmVersion) {
      return NextResponse.json({ error: `Wpisany numer nie zgadza się z wersją ${version.version}.` }, { status: 409 });
    }
    await activateAiConfigVersion(id, admin.email);
    console.warn(`[ai-config] version ${version.version} activated by ${admin.email}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
