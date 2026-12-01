import { getSupabaseAdmin } from "@/lib/supabase/server";
import { validateAiConfig, type AiConfig } from "@/lib/ai-config/schema";
import type { OrderRecord } from "@/types/order";

/**
 * Versions of the AI production configuration in Supabase (table ai_config_versions,
 * migration 0011). Read on every production start, so changes need no redeploy or restart.
 */

export interface AiConfigVersionSummary {
  id: string;
  version: number;
  status: "active" | "inactive";
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  activatedBy: string | null;
  activatedAt: string | null;
}

export interface AiConfigVersion extends AiConfigVersionSummary {
  config: AiConfig;
}

type Row = {
  id: string; version: number; status: "active" | "inactive"; note: string | null; config: unknown;
  created_by: string | null; created_at: string; activated_by: string | null; activated_at: string | null;
};

const SUMMARY_COLUMNS = "id,version,status,note,created_by,created_at,activated_by,activated_at";

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Brak konfiguracji Supabase — konfiguracja AI jest niedostępna.");
  return supabase;
}

function summary(row: Row): AiConfigVersionSummary {
  return {
    id: row.id, version: row.version, status: row.status, note: row.note,
    createdBy: row.created_by, createdAt: row.created_at,
    activatedBy: row.activated_by, activatedAt: row.activated_at,
  };
}

function withConfig(row: Row): AiConfigVersion {
  const checked = validateAiConfig(row.config);
  // A stored version was validated when saved; this guards against manual edits in the database.
  if (!checked.ok) throw new Error(`Wersja ${row.version} konfiguracji AI jest nieprawidłowa: ${checked.errors[0]}`);
  return { ...summary(row), config: checked.config };
}

/** Saved versions never change, so they can be cached for the life of the process. */
const versionCache = new Map<string, AiConfigVersion>();

export async function getAiConfigVersion(id: string): Promise<AiConfigVersion> {
  const cached = versionCache.get(id);
  if (cached) return cached;
  const { data, error } = await db().from("ai_config_versions").select(`${SUMMARY_COLUMNS},config`).eq("id", id).maybeSingle();
  if (error) throw new Error(`Nie udało się pobrać konfiguracji AI: ${error.message}`);
  if (!data) throw new Error(`Nie ma wersji konfiguracji AI ${id}.`);
  const version = withConfig(data as Row);
  versionCache.set(id, version);
  return version;
}

export async function getActiveAiConfig(): Promise<AiConfigVersion> {
  const { data, error } = await db().from("ai_config_versions").select(`${SUMMARY_COLUMNS},config`).eq("status", "active").maybeSingle();
  if (error) throw new Error(`Nie udało się pobrać aktywnej konfiguracji AI: ${error.message}`);
  if (!data) throw new Error("Brak aktywnej konfiguracji AI — uruchom migrację 0011_ai_config_versions.sql.");
  return withConfig(data as Row);
}

/**
 * The configuration an order is produced with. The first call snapshots the active version
 * on the order (the caller saves it); every later step and retry uses that same version.
 */
export async function aiConfigForOrder(order: OrderRecord): Promise<AiConfig> {
  if (order.aiConfig?.id) return (await getAiConfigVersion(order.aiConfig.id)).config;
  const active = await getActiveAiConfig();
  order.aiConfig = { id: active.id, version: active.version };
  versionCache.set(active.id, active);
  return active.config;
}

export async function listAiConfigVersions(): Promise<AiConfigVersionSummary[]> {
  const { data, error } = await db().from("ai_config_versions").select(SUMMARY_COLUMNS).order("version", { ascending: false }).limit(200);
  if (error) throw new Error(`Nie udało się pobrać historii konfiguracji AI: ${error.message}`);
  return (data as Row[]).map(summary);
}

/** Saves a new, inactive version (validated). Returns it. */
export async function createAiConfigVersion(config: unknown, note: string | undefined, by: string): Promise<AiConfigVersion> {
  const checked = validateAiConfig(config);
  if (!checked.ok) throw new AiConfigValidationError(checked.errors);
  const { data: last, error: lastError } = await db().from("ai_config_versions").select("version").order("version", { ascending: false }).limit(1).maybeSingle();
  if (lastError) throw new Error(`Nie udało się ustalić numeru wersji: ${lastError.message}`);
  const { data, error } = await db().from("ai_config_versions").insert({
    version: ((last as { version: number } | null)?.version ?? 0) + 1,
    status: "inactive",
    note: note?.trim().slice(0, 300) || null,
    config: checked.config,
    created_by: by,
  }).select(`${SUMMARY_COLUMNS},config`).single();
  if (error) throw new Error(`Nie udało się zapisać wersji: ${error.message}`);
  return withConfig(data as Row);
}

/** Activates a version (re-validated); new productions use it from the next start. */
export async function activateAiConfigVersion(id: string, by: string): Promise<void> {
  const version = await getAiConfigVersion(id); // validates the stored config
  const { error } = await db().rpc("activate_ai_config_version", { p_id: version.id, p_by: by });
  if (error) throw new Error(`Nie udało się aktywować wersji: ${error.message}`);
}

export async function ordersForAiConfigVersion(id: string): Promise<Array<{ orderId: string; recipientName: string; state: string; updatedAt: string }>> {
  const { data, error } = await db().from("productions")
    .select("order_id,state,updated_at,orders(recipient_name)")
    .eq("parameters_json->aiConfig->>id", id)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Nie udało się pobrać zamówień tej wersji: ${error.message}`);
  return (data as unknown as Array<{ order_id: string; state: string; updated_at: string; orders: { recipient_name: string } | null }>).map((r) => ({
    orderId: r.order_id, state: r.state, updatedAt: r.updated_at, recipientName: r.orders?.recipient_name ?? "—",
  }));
}

export class AiConfigValidationError extends Error {
  constructor(readonly errors: string[]) {
    super(`Konfiguracja AI jest nieprawidłowa: ${errors.slice(0, 3).join(" ")}`);
  }
}
