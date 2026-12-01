import { NextResponse } from "next/server";
import { z } from "zod";
import { validateAiConfig } from "@/lib/ai-config/schema";
import { previewSampleSchema } from "@/lib/ai-config/preview";
import { requireAdmin } from "@/lib/ai-config/admin-guard";
import { generateLyricsWithOpenAI, getOpenAI } from "@/services/openai/openai-service";
import { recipientProfile } from "@/workflows/production/profiles";

export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({ config: z.unknown(), sample: previewSampleSchema.prefault({}) });

/** Generates real lyrics with a (possibly unsaved) configuration — costs about $0.02. */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  if (!getOpenAI()) return NextResponse.json({ error: "Brak klucza OpenAI." }, { status: 503 });
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Nieprawidłowe dane." }, { status: 400 });
  const checked = validateAiConfig(body.data.config);
  if (!checked.ok) return NextResponse.json({ ok: false, errors: checked.errors }, { status: 422 });
  const { sample } = body.data;
  const profile = recipientProfile(checked.config, sample.recipientType);
  try {
    const res = await generateLyricsWithOpenAI(checked.config, {
      recipientName: sample.recipientName,
      occasion: sample.occasion === "brak" ? undefined : sample.occasion === "urodziny" ? "Urodziny" : "Imieniny",
      relation: profile.relation,
      age: sample.age,
      hobbies: sample.hobbies || undefined,
      dedication: sample.sender || undefined,
      mood: "wesola",
      perspective: profile.perspective,
    });
    const usd = res.usage.reduce((sum, u) => sum + u.usd, 0);
    return NextResponse.json({ ok: true, title: res.title, lyrics: res.lyrics, errors: res.errors, attempts: res.attempts, usd });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Test nie powiódł się." }, { status: 502 });
  }
}
