import { NextResponse } from "next/server";
import { z } from "zod";
import { createAiConfigVersion, listAiConfigVersions } from "@/lib/ai-config/store";
import { errorResponse, requireAdmin } from "@/lib/ai-config/admin-guard";

export const runtime = "nodejs";

/** History of AI configuration versions (newest first). */
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  try {
    return NextResponse.json({ versions: await listAiConfigVersions() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

const createSchema = z.object({ config: z.unknown(), note: z.string().trim().min(3, "Opisz zmianę (min. 3 znaki).").max(300) });

/** Saves a new, inactive version (validated). Activation is a separate, confirmed step. */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const body = createSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Nieprawidłowe dane." }, { status: 400 });
  try {
    const version = await createAiConfigVersion(body.data.config, body.data.note, admin.email);
    return NextResponse.json({ version }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
