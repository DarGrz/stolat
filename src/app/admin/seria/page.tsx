import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { listSeries, warsawToday } from "@/lib/film-series";
import { orderStore } from "@/lib/orders-store";
import { SeriesClient, type SeriesStartedFilm } from "@/components/admin/SeriesClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seria filmów", robots: { index: false, follow: false } };

/** Films planned ahead (e.g. popular names), made and published automatically at set times. */
export default async function AdminSeriesPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  const result = await listSeries().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
  const error = result instanceof Error ? result.message : null;
  const { planned, started } = result instanceof Error ? { planned: [], started: [] } : result;
  const orders = await Promise.all(started.map((s) => (s.orderId ? orderStore.findByIdAsync(s.orderId).catch(() => null) : null)));
  const startedFilms: SeriesStartedFilm[] = started.map((s, i) => ({
    ...s,
    state: orders[i]?.productionState ?? null,
    youtubeId: orders[i]?.youtubeResult?.videoId ?? null,
  }));

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Seria filmów</h1>
            <p className="admin-muted text-sm mt-1">Imiona zaplanowane na stałe godziny. Filmy robią się same i idą na YouTube i Facebooka.</p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{error} — czy migracja 0014_film_series.sql jest uruchomiona?</p>}
        <SeriesClient planned={planned} started={startedFilms} today={warsawToday()} />
      </div>
    </div>
  );
}
