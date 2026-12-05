/**
 * Read-only: the funnel of the order page since a date (default: last 7 days):
 * orders → clip ready → played → heard to the end → tapped pay → paid.
 * Play/heard/pay are recorded since the preview-event API (2026-12-05).
 *   npx tsx --env-file=.env.local scripts/preview-funnel.ts [2026-12-05T18:00:00Z]
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";

const LOCAL = new Set(["::1", "127.0.0.1", "::ffff:127.0.0.1"]);
const since = process.argv[2] ?? new Date(Date.now() - 7 * 864e5).toISOString();

const sb = getSupabaseAdmin();
if (!sb) throw new Error("Brak Supabase (zmienne z .env.local).");
const { data, error } = await sb.from("orders").select("id,payment_status").gte("created_at", since);
if (error) throw new Error(error.message);

const n = { orders: 0, clip: 0, played: 0, heard15: 0, heardAll: 0, payTap: 0, paid: 0, paidWithClip: 0 };
for (const r of data ?? []) {
  const o = await orderStore.findByIdAsync(r.id);
  if (!o || o.createdByAdmin || LOCAL.has(o.visitor?.ip ?? "")) continue;
  const p = o.songPreview ?? {};
  const clip = Boolean(o.assets?.audioPreview) || r.payment_status === "paid" && Boolean(p.startedAt);
  n.orders++;
  if (clip) n.clip++;
  if (p.playedAt) n.played++;
  if ((p.heardSeconds ?? 0) >= 15) n.heard15++;
  if ((p.heardSeconds ?? 0) >= 28) n.heardAll++;
  if (p.payClickedAt) n.payTap++;
  if (r.payment_status === "paid") { n.paid++; if (clip) n.paidWithClip++; }
}

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "-");
console.log(`Od ${since} (bez admina i localhost):`);
console.log(`Zamówienia (formularz wysłany)  ${n.orders}`);
console.log(`Próbka gotowa                   ${n.clip}  (${pct(n.clip, n.orders)} zamówień)`);
console.log(`Kliknęli play                   ${n.played}  (${pct(n.played, n.clip)} próbek)`);
console.log(`Słuchali ≥15 s                  ${n.heard15}  (${pct(n.heard15, n.played)} odsłuchów)`);
console.log(`Wysłuchali do końca             ${n.heardAll}  (${pct(n.heardAll, n.played)} odsłuchów)`);
console.log(`Kliknęli „Odbierz piosenkę”     ${n.payTap}  (${pct(n.payTap, n.clip)} próbek)`);
console.log(`Opłacone                        ${n.paid}  (z próbką: ${n.paidWithClip}, ${pct(n.paidWithClip, n.clip)} próbek)`);
