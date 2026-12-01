import { NextResponse } from "next/server";
import { z } from "zod";
import { validateAiConfig } from "@/lib/ai-config/schema";
import { previewSampleSchema, renderPromptPreview } from "@/lib/ai-config/preview";
import { requireAdmin } from "@/lib/ai-config/admin-guard";

export const runtime = "nodejs";

const bodySchema = z.object({ config: z.unknown(), sample: previewSampleSchema.prefault({}) });

/** Validates a (possibly unsaved) configuration and renders every prompt for a sample order. No AI calls. */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Nieprawidłowe dane." }, { status: 400 });
  const checked = validateAiConfig(body.data.config);
  if (!checked.ok) return NextResponse.json({ ok: false, errors: checked.errors }, { status: 422 });
  try {
    return NextResponse.json({ ok: true, preview: renderPromptPreview(checked.config, body.data.sample) });
  } catch (err) {
    return NextResponse.json({ ok: false, errors: [err instanceof Error ? err.message : String(err)] }, { status: 422 });
  }
}
