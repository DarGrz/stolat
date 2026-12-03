import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { sourceLabel } from "@/lib/attribution";
import { listVisits } from "@/lib/visits";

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
export default async function AdminVisitsPage({ searchParams }: { searchParams: Promise<{ dni?: string }> }) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const asked = Number((await searchParams).dni);
  const days = RANGES.find((d) => d === asked) ?? 7;
  const { visits, error } = await listVisits(days);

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
              <Link key={d} href={`/admin/odwiedziny?dni=${d}`} className={`${d === days ? "admin-primary" : "admin-secondary"} px-3 py-2 text-sm`}>
                {d === 1 ? "24 h" : `${d} dni`}
              </Link>
            ))}
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
          </div>
        </header>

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

        {visits.length > 0 && (
          <section className="admin-card rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-extrabold">Wszystkie wejścia</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left admin-muted">
                    <th className="py-1 pr-3">Kiedy</th><th className="pr-3">Źródło</th><th className="pr-3">Z strony</th><th className="pr-3">Wejście</th>
                    <th className="pr-3">Urządzenie</th><th className="pr-3">IP</th><th className="pr-3">Zamówił</th><th>Parametry</th>
                  </tr>
                </thead>
                <tbody>
                  {visits.map((v) => (
                    <tr key={v.id} className={`border-t border-[var(--line)] align-top ${v.orders ? "bg-green-50" : ""}`}>
                      <td className="py-1 pr-3 whitespace-nowrap">{time(v.createdAt)}</td>
                      <td className="pr-3 font-semibold">{sourceLabel(v)}</td>
                      <td className="pr-3">{v.referrer ?? "—"}</td>
                      <td className="pr-3">{v.landing ?? "/"}</td>
                      <td className="pr-3 whitespace-nowrap" title={v.userAgent}>{device(v.userAgent)}</td>
                      <td className="pr-3 whitespace-nowrap">{v.ip ?? "—"}</td>
                      <td className="pr-3">{v.orders ? `✅ ${v.orders}` : ""}</td>
                      <td className="admin-muted text-xs break-all max-w-[22rem]">{v.search || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
