import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { orderStore } from "@/lib/orders-store";
import { orderIdFromShareCode } from "@/lib/share-link";
import { signedStorageUrl } from "@/lib/storage";

/** Public page with just the film, for the person celebrating (link from the buyer's SMS). */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Piosenka dla Ciebie",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function FilmPage({ params }: { params: Promise<{ code: string }> }) {
  const id = orderIdFromShareCode((await params).code);
  const order = id ? await orderStore.findByIdAsync(id) : null;
  if (!order || order.paymentStatus === "refunded") notFound();

  const hours = 60 * 60 * 6;
  const [videoUrl, posterUrl] = await Promise.all([
    order.assets?.video16x9 ? signedStorageUrl(order.assets.video16x9, hours) : null,
    order.assets?.card16x9 ? signedStorageUrl(order.assets.card16x9, hours) : null,
  ]);
  const youtubeId = order.youtubeResult?.videoId;
  const title = order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`;
  const lines = [order.cardLines?.occasion, order.cardLines?.sender].filter(Boolean).join(" · ");

  return (
    <main className="bg-navy-bokeh min-h-screen px-4 pb-14 pt-10 sm:pt-14">
      <div className="mx-auto max-w-3xl">
        <p className="text-center text-sm font-extrabold tracking-wide text-[var(--gold-light)]">StoLatCi.pl</p>
        <p className="mt-6 text-center text-xs font-bold uppercase tracking-[0.3em] text-[var(--gold)]">Piosenka dla Ciebie</p>
        <h1 className="mt-3 text-center font-serif text-[2rem] leading-tight text-white sm:text-5xl">{title}</h1>
        {lines ? <p className="mt-3 text-center font-serif italic text-[var(--gold-light)]">{lines}</p> : null}

        <div className="mt-8 overflow-hidden rounded-3xl border border-[var(--gold)]/40 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
          {videoUrl ? (
            <video src={videoUrl} poster={posterUrl ?? undefined} controls playsInline preload="metadata" className="aspect-video w-full" />
          ) : youtubeId ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}`}
              title={title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full"
            />
          ) : (
            <div className="flex aspect-video items-center justify-center p-6 text-center text-[var(--gold-light)]">
              {order.assetsPurgedAt ? "Ten film nie jest już dostępny." : "Film jest jeszcze przygotowywany. Zajrzyj tu za kilka minut."}
            </div>
          )}
        </div>

        <div className="mt-12 text-center">
          <p className="text-sm text-white/65">Chcesz komuś sprawić taką niespodziankę?</p>
          <Link href="/" className="btn-gold mt-4 px-7 py-3.5 text-[15px]">
            Zamów piosenkę z teledyskiem
          </Link>
        </div>
      </div>
    </main>
  );
}
