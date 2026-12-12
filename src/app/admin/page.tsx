import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { kickStalledProductions } from "@/workflows/production/pipeline";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG, formatPricePln } from "@/lib/config";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { AdminWorkflowClient } from "@/components/admin/AdminWorkflowClient";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";
import { AdminCreateOrderForm } from "@/components/admin/AdminCreateOrderForm";
import { AdminBalances } from "@/components/admin/AdminBalances";
import { FormOptionsSwitch } from "@/components/admin/FormOptionsSwitch";
import { getFormOptions } from "@/lib/form-options";
import { facebookPublicationsForOrders, markStaleFacebookPublications } from "@/workflows/production/facebook";
import { facebookConfig } from "@/services/facebook/facebook-service";
import { instagramConfig, instagramEnabled, visibleSocialPublications } from "@/services/facebook/instagram-service";
import { resolveTikTokConfig, tiktokEnabled } from "@/services/postforme/postforme-service";
import { sourceLabel } from "@/lib/attribution";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel administracyjny",
  robots: { index: false, follow: false },
};

export default async function AdminDashboardPage() {
  const adminUser = await getAuthenticatedAdminUser();
  if (!adminUser) {
    redirect("/admin/login");
  }

  const orders = await orderStore.listAllAsync();
  // Safety net: orders that stopped between steps (lost hand-off) get a new trigger.
  after(async () => {
    const kicked = await kickStalledProductions();
    if (kicked) console.warn(`[admin] restarted ${kicked} stalled production(s)`);
  });
  const shortsToLink = orders.filter((o) => o.youtubeShortResult?.videoId && o.youtubeResult?.videoId && !o.youtubeShortResult.relatedLinkedAt).length;
  const paidOrders = orders.filter((o) => o.paymentStatus === "paid" && !o.createdByAdmin);
  // Where customers come from: orders started (form sent) and paid, per source.
  const bySource = new Map<string, { started: number; paid: number }>();
  for (const o of orders) {
    if (o.createdByAdmin || !o.visitor) continue;
    const key = sourceLabel(o.visitor);
    const row = bySource.get(key) ?? { started: 0, paid: 0 };
    row.started++;
    if (o.paymentStatus === "paid") row.paid++;
    bySource.set(key, row);
  }
  const sources = [...bySource.entries()].sort((a, b) => b[1].paid - a[1].paid || b[1].started - a[1].started);
  let facebookNotice: string | null = null;
  try {
    if (!facebookConfig()) facebookNotice = "Publikacja na Facebooku jest wyłączona.";
  } catch (error) {
    facebookNotice = error instanceof Error ? error.message : "Błędna konfiguracja Facebooka.";
  }
  let instagramNotice: string | null = null;
  try {
    // While Instagram is switched off it is simply not shown; only a broken configuration is reported.
    instagramConfig();
  } catch (error) {
    instagramNotice = error instanceof Error ? error.message : "Błędna konfiguracja Instagrama.";
  }
  let tiktokNotice: string | null = null;
  try {
    // Like Instagram: off = not shown; on but not set up (no key, no TikTok account) = reported.
    await resolveTikTokConfig();
  } catch (error) {
    tiktokNotice = error instanceof Error ? error.message : "Błędna konfiguracja TikToka.";
  }
  if (!facebookNotice || (instagramEnabled() && !instagramNotice) || (tiktokEnabled() && !tiktokNotice)) await markStaleFacebookPublications();
  const facebookPublications = visibleSocialPublications(await facebookPublicationsForOrders(orders.map((order) => order.id)));

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">
              StoLatCi.pl Admin · {adminUser.email}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              Panel zarządzania
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin/nowy-film" className="admin-primary px-4 py-2 text-sm">
              Nowy film jak klient
            </Link>
            <Link href="/admin/sama-piosenka" className="admin-primary px-4 py-2 text-sm">
              Sama piosenka (MP3)
            </Link>
            <Link href="/admin/piosenki" className="admin-primary px-4 py-2 text-sm">
              Piosenki Sto Lat Ci
            </Link>
            <Link href="/admin/odwiedziny" className="admin-primary px-4 py-2 text-sm">
              Odwiedziny
            </Link>
            <Link href="/admin/rynki" className="admin-primary px-4 py-2 text-sm">
              Rynki i VAT
            </Link>
            <Link href="/admin/dziennik" className="admin-primary px-4 py-2 text-sm">
              Dziennik
            </Link>
            <Link href="/admin/koncert" className="admin-primary px-4 py-2 text-sm">
              Koncert
            </Link>
            <Link href="/admin/seria" className="admin-primary px-4 py-2 text-sm">
              Seria filmów
            </Link>
            <Link href="/admin/piosenki-dnia" className="admin-primary px-4 py-2 text-sm">
              Piosenki dnia
            </Link>
            <Link href="/admin/imieniny" className="admin-primary px-4 py-2 text-sm">
              Dziś imieniny
            </Link>
            <a
              href="/api/admin/google-conversions?days=7"
              title="Zakupy z reklam Google z ostatnich 7 dni, których przeglądarka nie zgłosiła — do wgrania w Google Ads: Menedżer danych → Wysyłanie pliku → konwersje offline"
              className="admin-secondary px-4 py-2 text-sm"
            >
              Konwersje Google (CSV)
            </a>
            <Link href="/admin/ai-config" className="admin-primary px-4 py-2 text-sm">
              Konfiguracja AI
            </Link>
            <Link href="/admin/youtube" className="admin-secondary px-4 py-2 text-sm">
              Powiązania YouTube{shortsToLink ? ` (${shortsToLink})` : ""}
            </Link>
            <Link
              href="/"
              className="admin-secondary px-4 py-2 text-sm"
            >
              ← Podgląd strony głównej
            </Link>
            <AdminLogoutButton />
          </div>
        </header>

        <AdminBalances />

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="admin-card rounded-xl p-5">
            <p className="admin-muted text-sm">Zamówienia w sesji</p>
            <p className="admin-accent text-2xl font-extrabold mt-1">{orders.length}</p>
          </div>
          <div className="admin-card rounded-xl p-5">
            <p className="admin-muted text-sm">Opłacone zamówienia</p>
            <p className="admin-accent text-2xl font-extrabold mt-1">{paidOrders.length}</p>
          </div>
          <div className="admin-card rounded-xl p-5">
            <p className="admin-muted text-sm">Cena produktu</p>
            <p className="admin-accent text-2xl font-extrabold mt-1">{formatPricePln()}</p>
          </div>
          <div className="admin-card rounded-xl p-5">
            <p className="admin-muted text-sm">Dostawca muzyki</p>
            <p className="admin-accent text-2xl font-extrabold mt-1 uppercase">
              {APP_CONFIG.musicProvider}
            </p>
          </div>
        </section>

        <section className="admin-card rounded-2xl p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-1">Skąd przychodzą klienci</h2>
          <p className="admin-muted text-sm mb-4">
            Ostatnie zamówienia według źródła wejścia na stronę (linki z UTM, kliknięcia reklam, strona, z której przyszli).
          </p>
          {sources.length ? (
            <table className="w-full text-left text-sm">
              <thead>
                <tr><th className="py-1.5 pr-4">Źródło</th><th className="py-1.5 pr-4">Wysłane formularze</th><th className="py-1.5 pr-4">Opłacone</th><th className="py-1.5">Konwersja</th></tr>
              </thead>
              <tbody>
                {sources.map(([label, s]) => (
                  <tr key={label}>
                    <td className="py-1.5 pr-4 font-semibold">{label}</td>
                    <td className="py-1.5 pr-4">{s.started}</td>
                    <td className="py-1.5 pr-4">{s.paid}</td>
                    <td className="py-1.5">{Math.round((s.paid / s.started) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="admin-muted text-sm">Brak danych — źródła zapisują się od tej wersji, przy nowych zamówieniach.</p>
          )}
        </section>

        <FormOptionsSwitch options={await getFormOptions()} />

        <section className="admin-card rounded-2xl p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-1">Nowy film bez płatności</h2>
          <p className="admin-muted text-sm mb-4">
            Produkcja rusza od razu i kosztuje tyle samo co zamówienie klienta (ok. $1).
          </p>
          <AdminCreateOrderForm adminEmail={adminUser.email ?? ""} />
        </section>

        <section className="admin-card rounded-2xl p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-4">
            Ostatnie zamówienia — produkcja automatyczna
          </h2>
          {(facebookNotice || instagramNotice || tiktokNotice) && (
            <p className="mb-4 text-sm text-amber-900">{[facebookNotice, instagramNotice, tiktokNotice].filter(Boolean).join(" ")}</p>
          )}
          <AdminWorkflowClient initialOrders={orders} facebookPublications={facebookPublications} />
        </section>
      </div>
    </div>
  );
}
