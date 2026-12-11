import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Gift tiles of the order form the admin can switch on and off ("Wybierz prezent w teledysku"):
 * "Postacie" (singers, musicians, Santa and the Three Kings) and "Niespodzianka". Both hidden
 * unless switched on in the panel (decided 2026-12-11).
 */
export interface FormOptions {
  characters: boolean;
  surprise: boolean;
}

export const DEFAULT_FORM_OPTIONS: FormOptions = { characters: false, surprise: false };
const KEY = "form_options";
const TTL_MS = 15_000;
let cached: { value: FormOptions; at: number } | null = null;

export function parseFormOptions(value: unknown): FormOptions {
  const v = (value ?? {}) as Partial<Record<keyof FormOptions, unknown>>;
  return { characters: v.characters === true, surprise: v.surprise === true };
}

/** What the form offers now (cached 15 s per server). */
export async function getFormOptions(): Promise<FormOptions> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const db = getSupabaseAdmin();
  let value = DEFAULT_FORM_OPTIONS;
  if (db) {
    const { data, error } = await db.from("site_settings").select("value").eq("key", KEY).maybeSingle();
    if (!error && data) value = parseFormOptions((data as { value?: unknown }).value);
  }
  cached = { value, at: Date.now() };
  return value;
}

export async function setFormOptions(value: FormOptions): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Brak konfiguracji bazy danych.");
  const { error } = await db.from("site_settings").upsert({ key: KEY, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Nie udało się zapisać: ${error.message}`);
  cached = { value, at: Date.now() };
}
