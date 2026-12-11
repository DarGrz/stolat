import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { MarketSettingsClient } from "@/components/admin/MarketSettingsClient";
import { inMarket, MARKET_LABELS, MARKETS, parseMarket, STATUS_LABELS } from "@/lib/market/country";
import { computeMarketStats, loadStatsOrders, loadStatsVisits, periodStart } from "@/lib/market/stats";
import { getMarketSettings, loadThresholdSales } from "@/lib/market/store";
import { OSS_THRESHOLD_GROSZE, thresholdForYear, VAT_MODE_LABELS } from "@/lib/market/vat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rynki i VAT", robots: { index: false, follow: false } };

const RANGES = [7, 30, 90, 365] as const;
const zl = (grosze: number | null | undefined) =>
  typeof grosze === "number" ? `${(grosze / 100).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł` : "—";
const time = (iso: string) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" });

/** Sales per market (country), the OSS threshold counter and the VAT settings. */
export default async function AdminMarketsPage({ searchParams }: { searchParams: Promise<{ dni?: string; rynek?: string }> }) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const params = await searchParams;
  const days = RANGES.find((d) => d === Number(params.dni)) ?? 30;
  const market = parseMarket(params.rynek);
  const { since, year } = periodStart(days);

  const [settings, ordersResult, visitsResult, thresholdSales] = await Promise.all([
    getMarketSettings(), loadStatsOrders(since), loadStatsVisits(since), loadThresholdSales(`${year - 2}-12-31T00:00:00Z`),
  ]);
  const rows = computeMarketStats(ordersResult.orders, visitsResult.visits, settings, since);
  const shownRows = market === "all" ? rows : rows.filter((r) => r.market === market || r.market === "all");
  const thresholds = [year, year - 1].map((y) => thresholdForYear(y, thresholdSales, settings.manualSales, settings.vatRates.PL ?? 23));
  const paid = ordersResult.orders.filter((o) => o.paid && inMarket(o.market?.customerCountry, market)).reverse();
  const noCountry = ordersResult.orders.length > 0 && ordersResult.orders.every((o) => o.market === undefined);
  const href = (p: { dni?: number; rynek?: string }) => `/admin/rynki?dni=${p.dni ?? days}&rynek=${p.rynek ?? market}`;

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Rynki i VAT</h1>
            <p className="admin-muted text-sm mt-1">Rynek = kraj klienta ustalony z IP (Vercel) i płatności. Odwiedziny według kraju IP. Zamówienia klientów, bez filmów admina.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((d) => (
              <Link key={d} href={href({ dni: d })} className={`${d === days ? "admin-primary" : "admin-secondary"} px-3 py-2 text-sm`}>{d === 365 ? "rok" : `${d} dni`}</Link>
            ))}
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Filtr kraju">
          {MARKETS.map((m) => (
            <Link key={m} href={href({ rynek: m })} className={`${m === market ? "admin-primary" : "admin-secondary"} px-3 py-1.5 text-sm`}>{MARKET_LABELS[m]}</Link>
          ))}
        </nav>

        {(ordersResult.error || visitsResult.error) && (
          <p className="admin-card rounded-xl p-4 text-sm text-red-700">{ordersResult.error ?? visitsResult.error}</p>
        )}
        {noCountry && (
          <p className="admin-card rounded-xl p-4 text-sm text-amber-900">Baza nie ma jeszcze kolumn kraju: uruchom migrację supabase/migrations/0020_market_country.sql. Do tego czasu wszystko jest „nieustalone”.</p>
        )}

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Próg sprzedaży transgranicznej UE (OSS) · 42 000 zł netto</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {thresholds.map((t) => (
              <div key={t.year} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-bold">{t.year}{t.year === year ? " (bieżący)" : " (poprzedni)"}</span>
                  <span className={`font-bold tabular-nums ${t.level === 100 ? "text-red-700" : t.level ? "text-amber-800" : ""}`}>{t.percent.toFixed(1)}%</span>
                </div>
                <span className="block h-3 overflow-hidden rounded-full bg-[var(--line)]">
                  <span className={`block h-full rounded-full ${t.level === 100 ? "bg-red-600" : t.level ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${Math.min(100, t.percent)}%` }} />
                </span>
                <p className="admin-muted text-xs">
                  {zl(t.totalNetGrosze)} z {zl(OSS_THRESHOLD_GROSZE)} · sklep {zl(t.shopNetGrosze)} ({t.orders} zam.{t.estimatedNetGrosze ? `, w tym szacunek ${zl(t.estimatedNetGrosze)} bez zapisanego VAT` : ""}) · ręcznie {zl(t.manualNetGrosze)}
                </p>
                {t.level && <p className="text-xs font-semibold text-amber-900">Osiągnięto {t.level}% progu{t.level === 100 ? " — skontaktuj się z księgowością" : ""}.</p>}
              </div>
            ))}
          </div>
          <p className="admin-muted text-xs">Liczy się sprzedaż do konsumentów w innych krajach UE niż Polska (kraj klienta ustalony) plus wpisy ręczne. Powiadomienia e-mailem (ADMIN_EMAILS) przy 75, 90 i 100%.</p>
        </section>

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Rynki · ostatnie {days === 365 ? "12 miesięcy" : `${days} dni`}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left admin-muted">
                  <th className="py-1 pr-3">Rynek</th><th className="pr-3">Odwiedziny</th><th className="pr-3">Formularze</th><th className="pr-3">Piosenki</th>
                  <th className="pr-3">Zakupy</th><th className="pr-3">Konwersja</th><th className="pr-3">Brutto</th><th className="pr-3">Netto</th><th className="pr-3">VAT</th>
                  <th className="pr-3">Śr. zamówienie</th><th className="pr-3">Koszt produkcji</th><th className="pr-3">Reklamy</th><th>Wynik</th>
                </tr>
              </thead>
              <tbody>
                {shownRows.map((r) => (
                  <tr key={r.market} className={`border-t border-[var(--line)] tabular-nums ${r.market === "all" ? "font-bold" : ""}`}>
                    <td className="py-1 pr-3 font-semibold">{MARKET_LABELS[r.market]}</td>
                    <td className="pr-3">{r.visits}</td><td className="pr-3">{r.orders}</td><td className="pr-3">{r.songs}</td><td className="pr-3">{r.purchases}</td>
                    <td className="pr-3">{r.conversion === null ? "—" : `${(r.conversion * 100).toFixed(2)}%`}</td>
                    <td className="pr-3">{zl(r.grossGrosze)}</td>
                    <td className="pr-3" title={r.estimatedGrosze ? `w tym ${zl(r.estimatedGrosze)} szacunku stawką PL (VAT nie zapisany przy płatności)` : undefined}>{zl(r.netGrosze)}{r.estimatedGrosze ? "*" : ""}</td>
                    <td className="pr-3">{zl(r.vatGrosze)}{r.estimatedGrosze ? "*" : ""}</td>
                    <td className="pr-3">{zl(r.aovGrosze)}</td><td className="pr-3">{zl(r.productionCostGrosze)}</td>
                    <td className="pr-3">{zl(r.adCostGrosze)}</td>
                    <td className={r.profitGrosze !== null && r.profitGrosze < 0 ? "text-red-700" : ""}>{zl(r.profitGrosze)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="admin-muted text-xs">
            * szacunek: netto i VAT wyliczone stawką polską ({settings.vatRates.PL ?? 23}%) dla płatności bez zapisanego VAT. Konwersja = zakupy / odwiedziny tego rynku.
            Koszt produkcji = koszty AI wszystkich zamówień rynku (także nieopłaconych podglądów) po kursie {String(settings.usdPln).replace(".", ",")} zł/USD.
            Wynik = netto − produkcja − reklamy (gdy są wpisane koszty reklam z miesięcy tego okresu). Odwiedziny sprzed migracji 0020 są „nieustalone”.
          </p>
        </section>

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Eksport dla księgowości</h2>
          <form action="/api/admin/vat-export" className="flex flex-wrap items-center gap-2 text-sm">
            <label>od <input type="date" name="od" defaultValue={`${year}-01-01`} className="admin-field px-2 py-1" /></label>
            <label>do (bez tego dnia) <input type="date" name="do" defaultValue={`${year + 1}-01-01`} className="admin-field px-2 py-1" /></label>
            <button className="admin-primary px-4 py-1.5">Pobierz CSV</button>
          </form>
          <p className="admin-muted text-xs">Opłacone zamówienia klientów według daty płatności: rodzaj sprzedaży (krajowa / transgraniczna UE / poza UE / nieustalona), kraj klienta i jego źródła, kraj VAT, stawka, brutto, netto, VAT zapisany przy płatności; na końcu wpisy ręczne. Bez e-maili i danych kart.</p>
        </section>

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Ustawienia VAT · {VAT_MODE_LABELS[settings.vatMode]}</h2>
          <p className="admin-muted text-xs">Tryb zmienia się tylko ręcznie, po decyzji księgowości, i działa dla płatności od chwili zmiany. VAT zapisany przy płatności zostaje bez przeliczania.</p>
          <MarketSettingsClient initial={settings} />
        </section>

        <section className="admin-card rounded-xl p-5 space-y-3">
          <h2 className="text-lg font-extrabold">Opłacone zamówienia · {MARKET_LABELS[market]} · {paid.length}</h2>
          {paid.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left admin-muted"><th className="py-1 pr-3">Płatność</th><th className="pr-3">Kraj klienta</th><th className="pr-3">Status</th><th className="pr-3">IP</th><th className="pr-3">Kampania</th><th className="pr-3">Karta</th><th className="pr-3">Adres</th><th className="pr-3">Rachunek</th><th className="pr-3">Metoda</th><th className="pr-3">Brutto</th><th>VAT</th></tr></thead>
                <tbody>
                  {paid.slice(0, 300).map((o) => {
                    const m = o.market;
                    return (
                      <tr key={o.id} className={`border-t border-[var(--line)] tabular-nums ${m?.verificationStatus === "do_weryfikacji" ? "bg-amber-50" : ""}`}>
                        <td className="py-1 pr-3 whitespace-nowrap">{time(m?.paidAt ?? o.createdAt)}</td>
                        <td className="pr-3 font-semibold">{m?.customerCountry ?? "—"}</td>
                        <td className="pr-3">{m?.verificationStatus ? STATUS_LABELS[m.verificationStatus] : "nieustalony"}</td>
                        <td className="pr-3">{m?.ipCountry ?? "—"}</td><td className="pr-3">{m?.campaignCountry ?? "—"}</td>
                        <td className="pr-3">{m?.cardCountry ?? "—"}</td><td className="pr-3">{m?.billingCountry ?? "—"}</td><td className="pr-3">{m?.paymentCountry ?? "—"}</td>
                        <td className="pr-3">{[m?.paymentProvider, m?.paymentMethod].filter(Boolean).join(" · ") || "—"}</td>
                        <td className="pr-3">{zl(m?.grossAmount ?? o.amountGrosze)}</td>
                        <td>{typeof m?.vatAmount === "number" ? `${zl(m.vatAmount)} (${m.vatCountry} ${m.vatRate}%, ${m.taxScheme})` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="admin-muted text-sm">Brak opłaconych zamówień w tym okresie.</p>}
        </section>
      </div>
    </div>
  );
}
