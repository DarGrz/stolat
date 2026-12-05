/**
 * Read-only: how many orders paid per version of the perks on the order page (lib/perks-test).
 *   npx tsx --env-file=.env.local scripts/perks-ab.ts
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { PERK_VARIANTS, PERKS_TEST_SINCE, perksVariantFor } from "@/lib/perks-test";

const LOCAL = new Set(["::1", "127.0.0.1", "::ffff:127.0.0.1"]);

const sb = getSupabaseAdmin();
if (!sb) throw new Error("Brak Supabase (zmienne z .env.local).");
const { data, error } = await sb.from("orders").select("id,payment_status").gte("created_at", PERKS_TEST_SINCE);
if (error) throw new Error(error.message);

const rows = PERK_VARIANTS.map((v) => ({ name: v.name, orders: 0, paid: 0 }));
for (const r of data ?? []) {
  const o = await orderStore.findByIdAsync(r.id);
  if (!o || o.createdByAdmin || LOCAL.has(o.visitor?.ip ?? "")) continue;
  const row = rows[perksVariantFor(r.id)];
  row.orders++;
  if (r.payment_status === "paid") row.paid++;
}
console.log(`Zamówienia od ${PERKS_TEST_SINCE} (bez admina i localhost):`);
for (const [i, r] of rows.entries()) {
  const rate = r.orders ? `${((100 * r.paid) / r.orders).toFixed(0)}%` : "-";
  console.log(`${i + 1}. ${r.name.padEnd(22)} zamówień ${String(r.orders).padStart(3)}  opłaconych ${String(r.paid).padStart(3)}  (${rate})`);
}
