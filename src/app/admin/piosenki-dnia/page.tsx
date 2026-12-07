import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { signedStorageUrl } from "@/lib/storage";
import { HELD_UNTIL, getDailySongsDay, getDailySongsSettings, takeTopic, topicsText, unusedTopics, warsawNow } from "@/lib/daily-songs";
import { facebookPublicationsForOrders } from "@/workflows/production/facebook";
import { DailySongsClient, type DailySongView } from "@/components/admin/DailySongsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Piosenki dnia", robots: { index: false, follow: false } };

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Piosenki dnia": three short uplifting songs a day — switch, topics, today's and yesterday's songs. */
export default async function AdminDailySongsPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  const { date } = warsawNow();
  const settingsResult = await getDailySongsSettings().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
  const error = settingsResult instanceof Error ? settingsResult.message : null;
  const settings = settingsResult instanceof Error ? null : settingsResult;
  const days = (await Promise.all([date, shiftDate(date, -1)].map((d) => getDailySongsDay(d).catch(() => null)))).filter((d) => d !== null);
  const entries = days.flatMap((d) => d!.songs.map((s) => ({ date: d!.date, song: s })));
  const orderIds = entries.map((e) => e.song.orderId).filter((id): id is string => Boolean(id));
  const [orders, publications] = await Promise.all([
    Promise.all(orderIds.map((id) => orderStore.findByIdAsync(id).catch(() => null))),
    facebookPublicationsForOrders(orderIds).catch(() => []),
  ]);
  const songs: DailySongView[] = await Promise.all(entries.map(async ({ date: d, song }) => {
    const order = orders.find((o) => o?.id === song.orderId) ?? null;
    const daily = order?.freeSong?.daily;
    return {
      date: d,
      slot: song.slot,
      title: song.title,
      state: song.state,
      error: song.error ?? order?.lastError ?? null,
      orderId: song.orderId ?? null,
      productionState: order?.productionState ?? null,
      publishAt: daily?.publishAt ?? null,
      held: daily?.publishAt === HELD_UNTIL,
      tip: daily?.tip ?? null,
      lyrics: order?.lyricsResult?.lyrics ?? null,
      imageUrl: order?.assets?.verticalImage ? await signedStorageUrl(order.assets.verticalImage, 3600) : null,
      shortUrl: order?.assets?.short9x16 ? await signedStorageUrl(order.assets.short9x16, 3600) : null,
      filmUrl: order?.assets?.video16x9 ? await signedStorageUrl(order.assets.video16x9, 3600) : null,
      youtubeUrl: order?.youtubeResult?.url ?? null,
      youtubeShortUrl: order?.youtubeShortResult?.url ?? null,
      social: publications.filter((p) => p.order_id === song.orderId).map((p) => ({ kind: p.kind, state: p.state, error: p.last_error })),
    };
  }));

  // The next three topics in turn (what the next songs will be about).
  const next: string[] = [];
  if (settings) {
    let s = settings;
    for (let i = 0; i < 3; i++) {
      const taken = takeTopic(s);
      if (!taken) break;
      next.push(taken.topic.title);
      s = taken.settings;
    }
  }

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Piosenki dnia</h1>
            <p className="admin-muted text-sm mt-1">
              Trzy krótkie piosenki na dobry nastrój dziennie ({settings?.slots.join(", ") ?? "07:30, 12:30, 20:30"}). Cała piosenka: YouTube i Facebook; fragment: YouTube Shorts, Reels na Facebooku i Instagramie, TikTok — z odesłaniem do całej piosenki.
            </p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{error}</p>}
        {settings && (
          <DailySongsClient
            enabled={settings.enabled}
            topicsText={topicsText(settings.topics)}
            topicCount={settings.topics.length}
            unused={unusedTopics(settings)}
            next={next}
            musicStyle={settings.musicStyle}
            songs={songs}
          />
        )}
      </div>
    </div>
  );
}
