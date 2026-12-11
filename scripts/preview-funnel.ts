/**
 * Read-only: the funnel of the order page since a date (default: last 7 days):
 * orders → clip ready → played → heard to the end → tapped pay → paid.
 * Play/heard/pay are recorded since the preview-event API (2026-12-05).
 *   npx tsx --env-file=.env.local scripts/preview-funnel.ts [2026-12-05T18:00:00Z]
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { orderStore } from "@/lib/orders-store";
import { offersSecondVersion } from "@/lib/song-versions";
import { demoFilmFor, demoScenesB, DEMO_SCENES_SINCE, DEMO_SCENES_TESTED } from "@/lib/demo-film";
import { isChristmasSong } from "@/lib/christmas-song";

const LOCAL = new Set(["::1", "127.0.0.1", "::ffff:127.0.0.1"]);
const since = process.argv[2] ?? new Date(Date.now() - 7 * 864e5).toISOString();

const sb = getSupabaseAdmin();
if (!sb) throw new Error("Brak Supabase (zmienne z .env.local).");
const { data, error } = await sb.from("orders").select("id,payment_status").gte("created_at", since);
if (error) throw new Error(error.message);

/** A/B "Wersja 2": orders with a second clip, offered it (B) or not (A). */
const ab = { A: { orders: 0, payTap: 0, paid: 0 }, B: { orders: 0, payTap: 0, paid: 0, opened: 0, chose2: 0, paidWith2: 0 } };
/** A/B of the demo film wish scenes: big wishes (A) or small everyday ones (B). */
const scenes = { A: { orders: 0, played: 0, payTap: 0, paid: 0 }, B: { orders: 0, played: 0, payTap: 0, paid: 0 } };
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
  if (o.createdAt >= DEMO_SCENES_SINCE && clip && DEMO_SCENES_TESTED.has(demoFilmFor(o.motif?.kind, isChristmasSong(o), o.occasionType, o.customOccasion))) {
    const g = scenes[demoScenesB(o.id) ? "B" : "A"];
    g.orders++; if (p.playedAt) g.played++; if (p.payClickedAt) g.payTap++; if (r.payment_status === "paid") g.paid++;
  }
  if (o.assets?.audioPreviewAlt || (p.versions && r.payment_status === "paid")) {
    const paid = r.payment_status === "paid";
    if (offersSecondVersion(o.id)) {
      ab.B.orders++; if (p.payClickedAt) ab.B.payTap++; if (paid) ab.B.paid++;
      if (p.altPlayedAt) ab.B.opened++;
      if (p.chosenVersion === 2) { ab.B.chose2++; if (paid) ab.B.paidWith2++; }
    } else { ab.A.orders++; if (p.payClickedAt) ab.A.payTap++; if (paid) ab.A.paid++; }
  }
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

console.log(`\nTest „Wersja 2” (zamówienia z drugą próbką):`);
console.log(`A bez drugiej wersji            ${ab.A.orders} → kliknęli kup ${ab.A.payTap} (${pct(ab.A.payTap, ab.A.orders)}), opłacone ${ab.A.paid} (${pct(ab.A.paid, ab.A.orders)})`);
console.log(`B z drugą wersją                ${ab.B.orders} → kliknęli kup ${ab.B.payTap} (${pct(ab.B.payTap, ab.B.orders)}), opłacone ${ab.B.paid} (${pct(ab.B.paid, ab.B.orders)})`);
console.log(`  B: posłuchali wersji 2        ${ab.B.opened} (${pct(ab.B.opened, ab.B.orders)}), wybrali 2: ${ab.B.chose2}, z nich opłacone ${ab.B.paidWith2}`);

console.log(`\nTest przebitek w filmach demo (od ${DEMO_SCENES_SINCE}, tort/róże/niespodzianka/imieniny/przeprosiny/balony):`);
for (const [k, label] of [["A", "A duże życzenia     "], ["B", "B drobne życzenia   "]] as const) {
  const g = scenes[k];
  console.log(`${label}            ${g.orders} → play ${g.played}, kliknęli kup ${g.payTap} (${pct(g.payTap, g.orders)}), opłacone ${g.paid} (${pct(g.paid, g.orders)})`);
}
