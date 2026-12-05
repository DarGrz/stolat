import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { concertControl, concertLabel, isConcertEligible, listConcertExcluded, listConcertPlays } from "@/lib/concert";
import { ConcertClient, type ConcertFilm } from "@/components/admin/ConcertClient";
import { getYouTubeChannelId } from "@/services/youtube/youtube-service";
import { ConcertOptionSwitch } from "@/components/admin/ConcertOptionSwitch";
import { getConcertOptionMode } from "@/lib/concert-option";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Koncert życzeń", robots: { index: false, follow: false } };

/** The 24/7 YouTube live: is the streamer on, what plays, the queue, recent plays, films to leave out. */
export default async function AdminConcertPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  const [orders, controlOrError, plays, excluded, channelId, optionMode] = await Promise.all([
    orderStore.listAllAsync(),
    concertControl().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
    listConcertPlays(500).catch(() => []),
    listConcertExcluded().catch(() => new Set<string>()),
    getYouTubeChannelId().catch(() => null),
    getConcertOptionMode().catch(() => "open" as const),
  ]);

  const control = controlOrError instanceof Error ? null : controlOrError;
  const error = controlOrError instanceof Error ? controlOrError.message : null;

  const playCount = new Map<string, number>();
  for (const p of plays) playCount.set(p.orderId, (playCount.get(p.orderId) ?? 0) + 1);
  const lastPlayed = new Map<string, string>();
  for (const p of plays) if (!lastPlayed.has(p.orderId)) lastPlayed.set(p.orderId, p.startedAt);

  const films: ConcertFilm[] = orders.filter(isConcertEligible).map((o) => ({
    id: o.id,
    ...concertLabel(o),
    customer: !o.createdByAdmin,
    concert: Boolean(o.concert),
    deliveredAt: o.emailSentAt ?? o.updatedAt ?? o.createdAt,
    plays: playCount.get(o.id) ?? 0,
    lastPlayedAt: lastPlayed.get(o.id) ?? null,
    excluded: excluded.has(o.id),
    youtubeId: o.youtubeResult?.videoId ?? null,
  })).sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Koncert życzeń</h1>
            <p className="admin-muted text-sm mt-1">Transmisja 24/7 na YouTube. Najpierw opłacone zgłoszenia „Koncert Życzeń” (+29,99 zł), potem losowe starsze.</p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        {error && <p className="admin-card rounded-xl p-4 text-sm text-red-700">{error} — czy migracja 0013_concert.sql jest uruchomiona?</p>}
        <ConcertOptionSwitch mode={optionMode} waiting={films.filter((f) => f.customer && f.concert && !f.plays && !f.excluded).length} />
        <ConcertClient
          films={films}
          control={control}
          plays={plays.slice(0, 30)}
          channelId={channelId}
        />
      </div>
    </div>
  );
}
