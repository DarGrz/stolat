import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GiftIcon, PlayIcon } from "@heroicons/react/24/solid";
import { orderStore } from "@/lib/orders-store";
import { filmUrl, orderIdFromShareCode, shareMessage } from "@/lib/share-link";
import { ShareBox } from "@/components/order/ShareBox";
import { signedStorageUrl } from "@/lib/storage";
import { facebookFilmUrl } from "@/workflows/production/facebook-film-url";

/**
 * The film page. The person celebrating (link in the wishes) sees the film, the YouTube and
 * Facebook links and the wishes; the buyer (button in the delivery e-mail, "?wyslij=1") also
 * gets the box for sending the wishes by SMS or copying them.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Piosenka dla Ciebie",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function FilmPage({ params, searchParams }: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ wyslij?: string }>;
}) {
  const id = orderIdFromShareCode((await params).code);
  const forBuyer = (await searchParams).wyslij === "1";
  const order = id ? await orderStore.findByIdAsync(id) : null;
  if (!order || order.paymentStatus === "refunded") notFound();

  const hours = 60 * 60 * 6;
  const [videoUrl, posterUrl, facebookUrl] = await Promise.all([
    order.assets?.video16x9 ? signedStorageUrl(order.assets.video16x9, hours) : null,
    order.assets?.card16x9 ? signedStorageUrl(order.assets.card16x9, hours) : null,
    facebookFilmUrl(order.id),
  ]);
  const youtubeId = order.youtubeResult?.videoId;
  const youtubeUrl = order.youtubeResult?.url ?? null;
  const title = order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`;
  const lines = [order.cardLines?.occasion, order.cardLines?.sender].filter(Boolean).join(" · ");
  // The same wishes the buyer sends, without the link line.
  const wishes = shareMessage(order, "").split("\n").filter(Boolean);
  const button = "flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[16px] font-bold";

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_50%_25%,#fffdfa_0%,#fcf6f0_70%)] px-4 pb-14 pt-8 text-[#38282a] sm:pt-12">
      <div className="mx-auto max-w-3xl">
        <p className="flex items-center justify-center gap-1.5 font-serif text-xl font-semibold text-[#66102a]">
          <GiftIcon className="h-6 w-6 text-[#b66a19]" /> StoLatCi.pl
        </p>
        <p className="mt-6 text-center text-xs font-bold uppercase tracking-[0.3em] text-[#b66a19]">Piosenka dla Ciebie</p>
        <h1 className="mt-3 text-center font-serif text-[2rem] font-semibold leading-tight text-[#66102a] sm:text-5xl">{title}</h1>
        {lines ? <p className="mt-3 text-center font-serif text-lg italic text-[#8e5419]">{lines}</p> : null}

        <div className="mt-7 overflow-hidden rounded-3xl border border-[#e8d4c6] bg-black shadow-[0_14px_40px_#6b29182e]">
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
            <div className="flex aspect-video items-center justify-center bg-[#f8eee5] p-6 text-center text-[#66102a]">
              {order.assetsPurgedAt ? "Ten film nie jest już dostępny." : "Film jest jeszcze przygotowywany. Zajrzyj tu za kilka minut."}
            </div>
          )}
        </div>

        {(youtubeUrl || facebookUrl) && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {youtubeUrl && (
              <a href={youtubeUrl} target="_blank" rel="noopener noreferrer" className={`${button} bg-gradient-to-b from-[#a53d50] to-[#601028] text-white shadow-md`}>
                <PlayIcon className="h-5 w-5" /> Obejrzyj na YouTube
              </a>
            )}
            {facebookUrl && (
              <a href={facebookUrl} target="_blank" rel="noopener noreferrer" className={`${button} border-2 border-[#66102a] text-[#66102a]`}>
                <PlayIcon className="h-5 w-5" /> Obejrzyj na Facebooku
              </a>
            )}
          </div>
        )}

        {forBuyer && (
          <section className="mt-8 rounded-3xl border-2 border-[#d4a65a] bg-[#fffaf5] p-5 shadow-[0_6px_18px_#6935140f] sm:p-6">
            <h2 className="mb-5 text-center font-serif text-[1.7rem] font-semibold leading-tight text-[#66102a]">Wyślij życzenia z&nbsp;teledyskiem</h2>
            <ShareBox message={shareMessage(order, youtubeUrl || filmUrl(order.id))} />
          </section>
        )}

        {!forBuyer && <section className="mt-8 rounded-3xl border border-[#e8d4c6] bg-[#fffaf5] p-6 text-center shadow-[0_6px_18px_#6935140f]">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#b66a19]">Życzenia</p>
          <div className="mt-3 space-y-2 font-serif text-[1.2rem] leading-relaxed text-[#38282a]">
            {wishes.map((line, i) => (
              <p key={i} className={line.startsWith("–") ? "pt-1 italic text-[#8e5419]" : undefined}>{line}</p>
            ))}
          </div>
        </section>}
      </div>
    </main>
  );
}
