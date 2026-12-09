import { getSupabaseAdmin } from "@/lib/supabase/server";
import { parseEntry, type EntryInfo } from "@/lib/attribution";
import { isBot } from "@/lib/visits";

/**
 * How far visitors get in the order form: a record per opened form (its id made in the
 * browser), the furthest step reached and whether the order was sent. Only step numbers and
 * the visit's source, never what was typed. Table: supabase/migrations/0019_form_progress.sql.
 */

const LOOPBACK = new Set(["::1", "127.0.0.1", "::ffff:127.0.0.1"]);

/** The form's steps (components/generator/OrderForm STEPS). */
export const FORM_STEPS = ["Okazja", "Dla kogo", "Imię", "Dedykacja", "Charakter", "Motyw", "Podsumowanie"] as const;

/** Notes the step reached (never throws: a lost record never breaks the form). */
export async function recordFormStep(id: string, step: number, entry: EntryInfo | undefined, ip: string | undefined, userAgent: string | undefined, ownHost: string): Promise<void> {
  const db = getSupabaseAdmin();
  // Bots and tests on a local dev server are not visitors.
  if (!db || isBot(userAgent) || LOOPBACK.has(ip ?? "")) return;
  const now = new Date().toISOString();
  const v = parseEntry(entry, ownHost);
  const { error } = await db.from("form_progress").upsert({
    id, ip: ip?.slice(0, 64), user_agent: userAgent?.slice(0, 300),
    source: v.source, medium: v.medium, campaign: v.campaign, landing: v.landing, furthest_step: step,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) { console.error("[form-progress] insert", error.message); return; }
  // Only forward: going back a step keeps the furthest one.
  const { error: e2 } = await db.from("form_progress").update({ furthest_step: step, updated_at: now })
    .eq("id", id).lt("furthest_step", step).is("submitted_at", null);
  if (e2) console.error("[form-progress] update", e2.message);
}

/** The order was sent from this form (never throws). */
export async function markFormSent(id: string | undefined, orderId: string): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db || !id) return;
  const now = new Date().toISOString();
  const { error } = await db.from("form_progress")
    .update({ submitted_at: now, updated_at: now, order_id: orderId, furthest_step: FORM_STEPS.length - 1 })
    .eq("id", id).is("submitted_at", null);
  if (error) console.error("[form-progress] sent", error.message);
}

export interface FormRow {
  createdAt: string; ip?: string; source: string; medium?: string; campaign?: string;
  furthestStep: number; submitted: boolean;
}

/** Forms started in the last `days` days (newest first), without our own test addresses. */
export async function listFormProgress(days: number): Promise<{ rows: FormRow[]; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { rows: [], error: "Brak bazy danych." };
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await db.from("form_progress")
    .select("created_at, ip, source, medium, campaign, furthest_step, submitted_at")
    .gte("created_at", since).order("created_at", { ascending: false }).limit(5000);
  if (error) {
    return { rows: [], error: /form_progress/.test(error.message) && /exist|schema cache/i.test(error.message)
      ? "Brak tabeli form_progress: uruchom supabase/migrations/0019_form_progress.sql w Supabase (SQL Editor)." : error.message };
  }
  const own = new Set((process.env.PREVIEW_UNLIMITED_IPS ?? "").split(",").map((v) => v.trim()).filter(Boolean));
  const rows = ((data ?? []) as Array<{ created_at: string; ip: string | null; source: string | null; medium: string | null; campaign: string | null; furthest_step: number; submitted_at: string | null }>)
    .filter((r) => !r.ip || !own.has(r.ip))
    .map((r) => ({ createdAt: r.created_at, ip: r.ip ?? undefined, source: r.source ?? "bezpośrednio", medium: r.medium ?? undefined, campaign: r.campaign ?? undefined, furthestStep: r.furthest_step, submitted: Boolean(r.submitted_at) }));
  return { rows };
}

/** Started forms, how many reached each step (or further) and how many were sent. */
export function formFunnel(rows: Array<Pick<FormRow, "furthestStep" | "submitted">>): { started: number; reached: number[]; sent: number } {
  const reached = FORM_STEPS.map((_, i) => rows.filter((r) => r.submitted || r.furthestStep >= i).length);
  return { started: rows.length, reached, sent: rows.filter((r) => r.submitted).length };
}
