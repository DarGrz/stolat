import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { browserLabel, KIND_LABELS, listAdminEvents, type AdminEventKind } from "@/lib/admin/audit";
import { ADMIN_SESSION_MAX_HOURS } from "@/lib/admin/sessions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dziennik panelu", robots: { index: false, follow: false } };

const RANGES = [1, 7, 30, 90] as const;
const KINDS: Array<AdminEventKind | "all"> = ["all", "login", "login_failed", "change", "download", "security", "logout"];
const KIND_COLORS: Record<AdminEventKind, string> = {
  login: "#1d6b3a", login_failed: "#b3261e", logout: "#6b6b6b", change: "#66102a", download: "#8a5a00", security: "#b3261e",
};
/** Start of the period (outside the component: the clock is read once per request here). */
const since = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
const time = (iso?: string) => iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "medium" }) : "";

/** Who logged in, what was changed or downloaded in the panel, and from where. */
export default async function AdminLogPage({ searchParams }: { searchParams: Promise<{ dni?: string; rodzaj?: string }> }) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const params = await searchParams;
  const days = RANGES.find((d) => d === Number(params.dni)) ?? 7;
  const kind = KINDS.find((k) => k === params.rodzaj) ?? "all";
  const { events, error } = await listAdminEvents(since(days), 1000);
  const shown = kind === "all" ? events : events.filter((e) => e.kind === kind);
  const href = (p: { dni?: number; rodzaj?: string }) => `/admin/dziennik?dni=${p.dni ?? days}&rodzaj=${p.rodzaj ?? kind}`;

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Dziennik panelu</h1>
            <p className="admin-muted text-sm mt-1">
              Logowania, nieudane próby, zmiany i pobrania: kto, kiedy, skąd. Każde logowanie, eksporty danych i zmiany ustawień idą od razu e-mailem,
              reszta w podsumowaniu o 7:00. Sesja trwa najwyżej {ADMIN_SESSION_MAX_HOURS} h od logowania.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((d) => (
              <Link key={d} href={href({ dni: d })} className={`${d === days ? "admin-primary" : "admin-secondary"} px-3 py-2 text-sm`}>{d === 1 ? "24 h" : `${d} dni`}</Link>
            ))}
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Rodzaj zdarzenia">
          {KINDS.map((k) => (
            <Link key={k} href={href({ rodzaj: k })} className={`${k === kind ? "admin-primary" : "admin-secondary"} px-3 py-1.5 text-sm`}>
              {k === "all" ? "Wszystko" : KIND_LABELS[k]} ({k === "all" ? events.length : events.filter((e) => e.kind === k).length})
            </Link>
          ))}
        </nav>

        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{/relation|does not exist|schema cache/i.test(error) ? "Brak tabeli dziennika: trzeba zastosować migrację 0021_admin_audit.sql." : error}</p>}

        <section className="admin-card rounded-xl p-5">
          {shown.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left admin-muted"><th className="py-1 pr-4">Kiedy</th><th className="pr-4">Rodzaj</th><th className="pr-4">Kto</th><th className="pr-4">Co</th><th className="pr-4">Skąd</th><th>Urządzenie</th></tr></thead>
                <tbody>
                  {shown.map((e, i) => (
                    <tr key={`${e.createdAt}-${i}`} className="border-t border-[var(--line)] align-top">
                      <td className="py-1.5 pr-4 whitespace-nowrap">{time(e.createdAt)}</td>
                      <td className="pr-4 font-semibold whitespace-nowrap" style={{ color: KIND_COLORS[e.kind] }}>{KIND_LABELS[e.kind]}</td>
                      <td className="pr-4 break-all">{e.adminEmail ?? "—"}</td>
                      <td className="pr-4">{e.action}{e.target ? <span className="admin-muted"> · {e.target.slice(0, 12)}</span> : null}</td>
                      <td className="pr-4 whitespace-nowrap">{e.ip ?? "—"}{e.country ? ` (${e.country})` : ""}</td>
                      <td title={e.userAgent ?? ""}>{browserLabel(e.userAgent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !error && <p className="admin-muted text-sm">Brak zdarzeń w tym okresie.</p>}
        </section>
      </div>
    </div>
  );
}
