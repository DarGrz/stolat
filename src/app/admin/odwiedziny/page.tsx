import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { sourceLabel } from "@/lib/attribution";
import { listVisits } from "@/lib/visits";
import { FORM_STEPS, formFunnel, listFormProgress } from "@/lib/form-progress";
import { inMarket, MARKET_LABELS, MARKETS, parseMarket } from "@/lib/market/country";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Odwiedziny", robots: { index: false, follow: false } };

const RANGES = [1, 7, 30] as const;

/** Phone or computer, and the system, from the browser's user agent. */
function device(ua?: string): string {
  if (!ua) return "—";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "?";
  const app = /FBAN|FBAV|FB_IAB/.test(ua) ? " · Facebook" : /Instagram/.test(ua) ? " · Instagram" : /TikTok|musical_ly/.test(ua) ? " · TikTok" : "";
  return `${/Mobi|iPhone|Android/.test(ua) ? "📱" : "💻"} ${os}${app}`;
}

const time = (iso: string) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Every visit to the site with where it came from, like the source data of an order. */
export default async function AdminVisitsPage({ searchParams }: { searchParams: Promise<{ dni?: string; rynek?: string }> }) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const params = await searchParams;
  const days = RANGES.find((d) => d === Number(params.dni)) ?? 7;
  const market = parseMarket(params.rynek);
  const [{ visits: allVisits, error }, forms] = await Promise.all([listVisits(days), listFormProgress(days)]);
  // Country filter: by the country of the visit's IP (forms below are not split by country).
  const visits = allVisits.filter((v) => inMarket(v.ipCountry, market));
  const funnel = formFunnel(forms.rows);
  // The same funnel per source: where people give up.
  const formSources = [...Map.groupBy(forms.rows, (r) => sourceLabel(r)).entries()]
    .map(([label, rows]) => ({ label, ...formFunnel(rows) }))
    .sort((a, b) => b.started - a.started);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  // Visits and orders by source, most visits first.
  const bySource = new Map<string, { visits: number; ips: Set<string>; orders: number }>();
  for (const v of visits) {
    const key = sourceLabel(v);
    const row = bySource.get(key) ?? { visits: 0, ips: new Set<string>(), orders: 0 };
    row.visits++;
    if (v.ip) row.ips.add(v.ip);
    if (v.orders) row.orders++;
    bySource.set(key, row);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1].visits - a[1].visits);
  const people = new Set(visits.map((v) => v.ip).filter(Boolean)).size;

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Odwiedziny</h1>
            <p className="admin-muted text-sm mt-1">Każde wejście na stronę: skąd, kampania, strona wejścia, urządzenie. „Zamówił” = opłacone zamówienie z tego samego IP po wejściu.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((d) => (
              <Link key={d} href={`/admin/odwiedziny?dni=${d}&rynek=${market}`} className={`${d === days ? "admin-primary" : "admin-secondary"} px-3 py-2 text-sm`}>
                {d === 1 ? "24 h" : `${d} dni`}
              </Link>
            ))}
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Filtr kraju">
          {MARKETS.map((m) => (
            <Link key={m} href={`/admin/odwiedziny?dni=${days}&rynek=${m}`} className={`${m === market ? "admin-primary" : "admin-secondary"} px-3 py-1.5 text-sm`}>{MARKET_LABELS[m]}</Link>
          ))}
        </nav>

        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{error}</p>}

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Źródła · {visits.length} wejść, {people} osób (IP)</h2>
          {sources.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left admin-muted"><th className="py-1 pr-4">Źródło</th><th className="pr-4">Wejścia</th><th className="pr-4">Osoby</th><th className="pr-4">Zamówiło</th><th>Konwersja</th></tr></thead>
                <tbody>
                  {sources.map(([label, s]) => (
                    <tr key={label} className="border-t border-[var(--line)]">
                      <td className="py-1 pr-4 font-semibold">{label}</td><td className="pr-4">{s.visits}</td><td className="pr-4">{s.ips.size}</td>
                      <td className="pr-4">{s.orders}</td><td>{s.ips.size ? `${((s.orders / s.ips.size) * 100).toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !error && <p className="admin-muted text-sm">Brak wejść w tym okresie.</p>}
        </section>

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Formularz · {funnel.started} rozpoczętych, {funnel.sent} wysłanych ({pct(funnel.sent, funnel.started)})</h2>
          <p className="admin-muted text-xs">Rozpoczęty = wybrana okazja. Każdy krok liczy osoby, które do niego doszły (lub dalej). Bez naszych adresów testowych (PREVIEW_UNLIMITED_IPS) i botów.</p>
          {forms.error ? <p className="text-sm text-red-700">{forms.error}</p> : funnel.started === 0 ? <p className="admin-muted text-sm">Brak rozpoczętych formularzy w tym okresie.</p> : (
            <>
              <ol className="space-y-1.5 text-sm">
                {FORM_STEPS.map((name, i) => i === 0 ? null : (
                  <li key={name} className="flex items-center gap-3">
                    <span className="w-28 shrink-0">{i + 1}. {name}</span>
                    <span className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
                      <span className="block h-full rounded-full bg-[#b66a19]" style={{ width: pct(funnel.reached[i], funnel.started) }} />
                    </span>
                    <span className="w-28 shrink-0 text-right tabular-nums">{funnel.reached[i]} · {pct(funnel.reached[i], funnel.started)}</span>
                    <span className="admin-muted w-24 shrink-0 text-right text-xs tabular-nums">{i > 1 && funnel.reached[i - 1] > funnel.reached[i] ? `−${funnel.reached[i - 1] - funnel.reached[i]} odpadło` : ""}</span>
                  </li>
                ))}
                <li className="flex items-center gap-3 font-bold">
                  <span className="w-28 shrink-0">Wysłane</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
                    <span className="block h-full rounded-full bg-green-600" style={{ width: pct(funnel.sent, funnel.started) }} />
                  </span>
                  <span className="w-28 shrink-0 text-right tabular-nums">{funnel.sent} · {pct(funnel.sent, funnel.started)}</span>
                  <span className="admin-muted w-24 shrink-0 text-right text-xs tabular-nums">{funnel.reached[FORM_STEPS.length - 1] > funnel.sent ? `−${funnel.reached[FORM_STEPS.length - 1] - funnel.sent} odpadło` : ""}</span>
                </li>
              </ol>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left admin-muted"><th className="py-1 pr-4">Źródło</th><th className="pr-4">Rozpoczęło</th><th className="pr-4">Doszło do podsumowania</th><th className="pr-4">Wysłało</th><th>Porzuciło</th></tr></thead>
                  <tbody>
                    {formSources.map((f) => (
                      <tr key={f.label} className="border-t border-[var(--line)]">
                        <td className="py-1 pr-4 font-semibold">{f.label}</td><td className="pr-4">{f.started}</td>
                        <td className="pr-4">{f.reached[FORM_STEPS.length - 1]}</td><td className="pr-4">{f.sent} ({pct(f.sent, f.started)})</td>
                        <td>{f.started - f.sent} ({pct(f.started - f.sent, f.started)})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {visits.length > 0 && (
          <section className="admin-card rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-extrabold">Wszystkie wejścia</h2>
            <p className="admin-muted text-xs">Kliknij wiersz, żeby zobaczyć szczegóły.</p>
            <ul className="text-sm">
              {visits.map((v) => (
                <li key={v.id} className={`border-t border-[var(--line)] ${v.orders ? "bg-green-50" : ""}`}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 py-1.5 whitespace-nowrap [&::-webkit-details-marker]:hidden">
                      <span className="admin-muted w-3 text-xs transition-transform group-open:rotate-90">▸</span>
                      <span className="w-24 shrink-0 tabular-nums">{time(v.createdAt)}</span>
                      <span className="w-8 shrink-0 text-xs font-semibold" title="Kraj IP">{v.ipCountry ?? "?"}</span>
                      <span className="w-40 shrink-0 truncate font-semibold">{sourceLabel(v)}</span>
                      <span className="min-w-0 flex-1 truncate">{v.landing ?? "/"}</span>
                      <span className="hidden w-40 shrink-0 truncate sm:inline" title={v.userAgent}>{device(v.userAgent)}</span>
                      <span className="w-12 shrink-0 text-right">{v.orders ? `✅ ${v.orders}` : ""}</span>
                    </summary>
                    <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 pb-3 pl-6 text-xs">
                      <dt className="admin-muted">Z strony</dt><dd className="break-all">{v.referrer ?? "—"}</dd>
                      <dt className="admin-muted">Wejście</dt><dd className="break-all">{v.landing ?? "/"}</dd>
                      <dt className="admin-muted">Urządzenie</dt><dd>{device(v.userAgent)}</dd>
                      <dt className="admin-muted">IP</dt><dd>{v.ip ?? "—"}</dd>
                      <dt className="admin-muted">Kraj IP</dt><dd>{v.ipCountry ?? "nieustalony"}{v.campaignCountry ? ` · kampania ${v.campaignCountry}` : ""}</dd>
                      <dt className="admin-muted">Zamówił</dt><dd>{v.orders ? `tak, ${v.orders}` : "nie"}</dd>
                      <dt className="admin-muted">Parametry</dt><dd className="break-all">{v.search || "—"}</dd>
                      <dt className="admin-muted">Przeglądarka</dt><dd className="admin-muted break-all">{v.userAgent ?? "—"}</dd>
                    </dl>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
