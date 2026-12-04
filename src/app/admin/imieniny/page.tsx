import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { getNamedaySettings, namedayDayWithImages, plannedCards, warsawNow } from "@/lib/nameday-posts";
import { dayLabel } from "@/lib/namedays";
import { getNamedayAdsSettings } from "@/lib/nameday-posts/ads";
import { NamedayClient, type NamedayUpcoming } from "@/components/admin/NamedayClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dziś imieniny", robots: { index: false, follow: false } };

/** Daily "Dziś imieniny" cards on Facebook and Instagram: switch, today's cards, the next days. */
export default async function AdminNamedayPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  const { date } = warsawNow();
  const [settingsResult, today, adsSettings] = await Promise.all([
    getNamedaySettings().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
    namedayDayWithImages(date).catch(() => null),
    getNamedayAdsSettings().catch(() => null),
  ]);
  const ads = adsSettings && { enabled: adsSettings.enabled, budget: adsSettings.budget, error: adsSettings.error ?? null, campaignId: adsSettings.campaignId ?? null };
  const error = settingsResult instanceof Error ? settingsResult.message : null;
  const settings = settingsResult instanceof Error ? { enabled: false, prepareRequestedAt: null } : settingsResult;
  const upcoming: NamedayUpcoming[] = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    return { date: iso, label: dayLabel(iso.slice(5)), cards: plannedCards(iso) };
  });

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Dziś imieniny</h1>
            <p className="admin-muted text-sm mt-1">Codziennie karty 9:16 z imionami dnia: panowie o 6:00 i 7:00, panie o 8:00 i 9:00. Facebook (post ze zdjęciem) i Instagram (relacja).</p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{error}</p>}
        <NamedayClient enabled={settings.enabled} prepareRequested={Boolean(settings.prepareRequestedAt)} today={today} upcoming={upcoming} ads={ads} />
      </div>
    </div>
  );
}
