"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pollOrderStatus } from "./OrderStatusClient";

/** Time scale of the progress bar: the song is usually ready 100–120 s after the order, when the
 *  bar is near 90%; it moves fast at first and never stops before the end. */
const PROGRESS_SCALE_MS = 50_000;

/**
 * The page right after "Zamawiam" (and after coming back from the payment): the song is being
 * recorded, the payment button is there from the first second, and the first 30 s of the song
 * show up as soon as they are ready. The page refreshes itself until then, and once paid.
 */
export function SongPreviewOffer({ token, forWhom, previewUrl, preparing, startedAt, payUrl, price, publicFilm, expired }: {
  token: string;
  /** Unpaid for 48 hours: switched off, the song deleted. */
  expired: boolean;
  /** The film goes on our YouTube channel (the customer agreed): it can be shared with a link. */
  publicFilm: boolean;
  /** "dla Janusza" or "dla: Brajan". */
  forWhom: string;
  previewUrl: string | null;
  /** The song is being made (or about to be). */
  preparing: boolean;
  /** When the order was placed (ms), for the progress bar. */
  startedAt: number;
  payUrl: string;
  price: string;
}) {
  const router = useRouter();
  const waiting = !expired && !previewUrl && preparing;
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [waiting]);

  // Every 3 s while recording (6 s after): the clip is ready, or the order was paid (e.g. back
  // from the payment page with the browser's back button): show the page again with it.
  useEffect(() => pollOrderStatus(token, (s) => {
    if (s.paymentStatus !== "pending" || (waiting && s.previewReady)) router.refresh();
  }, waiting ? 3000 : 6000), [token, router, waiting]);

  const progress = Math.min(97, Math.max(4, 100 * (1 - Math.exp(-(now - startedAt) / PROGRESS_SCALE_MS))));
  const payButton = (
    <a href={payUrl} className="inline-flex w-full items-center justify-center rounded-full bg-[#66102a] px-7 py-4 text-lg font-bold text-[#fffaf3] no-underline shadow-md hover:bg-[#7d1734] sm:w-auto">
      Zapłać {price} i odbierz piosenkę →
    </a>
  );

  // What the customer gets, to read while the song is being recorded.
  const perks = (
    <ul className="list-disc space-y-2 pl-5 text-[15px] leading-snug text-[#38282a] marker:text-[#b66a19]">
      {publicFilm && (
        <li><strong>Teledysk trafi na YouTube.</strong> Wyślesz link SMS-em, na WhatsAppie czy Messengerze, a każdy od razu go odtworzy, bez pobierania i logowania.</li>
      )}
      {publicFilm && (
        <li><strong>Łatwo się podzielisz.</strong> Wrzucisz na Facebooka albo do rodzinnej grupy, a cała rodzina posłucha piosenki {forWhom}.</li>
      )}
      <li><strong>Pliki na zawsze.</strong> Teledysk i piosenka przyjdą na Twój e-mail, zwykle w kilka minut po płatności.</li>
    </ul>
  );

  if (expired) {
    return (
      <section className="space-y-3 rounded-2xl border border-[#e8d4c6] bg-[#fffaf5] p-5 sm:p-6">
        <h2 className="font-serif text-2xl font-semibold text-[#66102a]">To zamówienie wygasło</h2>
        <p className="text-sm leading-relaxed text-[#38282a]">
          Nie otrzymaliśmy płatności w ciągu 48 godzin, więc piosenka {forWhom} została usunięta. Możesz zamówić nową w kilka minut.
        </p>
        <Link href="/#zamow" className="inline-flex items-center justify-center rounded-full bg-[#66102a] px-7 py-3.5 text-base font-bold text-[#fffaf3] no-underline hover:bg-[#7d1734]">
          Zamów piosenkę od nowa →
        </Link>
      </section>
    );
  }

  return (
    <section id="odsluch" aria-labelledby="odsluch-title" className="scroll-mt-4 space-y-4 rounded-2xl border-2 border-[#d6a35c] bg-[#fffaf5] p-5 sm:p-6">
      {previewUrl ? (
        <>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Twoja piosenka już powstała 🎵</p>
            <h2 id="odsluch-title" className="mt-2 font-serif text-2xl font-semibold text-[#66102a]">Posłuchaj początku piosenki {forWhom}</h2>
          </div>
          <audio controls preload="metadata" className="w-full" src={previewUrl} aria-labelledby="odsluch-title" />
          <p className="text-sm leading-relaxed text-[#38282a]">
            To pierwsze 30 sekund. Po opłaceniu dostaniesz całą piosenkę z teledyskiem e-mailem, zwykle w kilka minut.
          </p>
          {perks}
        </>
      ) : waiting ? (
        <>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Zamówienie przyjęte</p>
            <h2 id="odsluch-title" className="mt-2 font-serif text-2xl font-semibold text-[#66102a]">🎵 Nagrywamy piosenkę {forWhom}…</h2>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f0e0d2]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label="Nagrywanie piosenki">
            <div className="h-full rounded-full bg-[#b66a19] transition-[width] duration-500 ease-linear" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-sm leading-relaxed text-[#38282a]">
            Za 1–2 minuty usłyszysz tutaj jej początek (strona odświeży się sama). Nie musisz czekać: możesz zapłacić od razu,
            a całą piosenkę z teledyskiem dostaniesz e-mailem, zwykle w kilka minut.
          </p>
          {perks}
        </>
      ) : (
        <h2 id="odsluch-title" className="font-serif text-2xl font-semibold text-[#66102a]">Zamówienie piosenki {forWhom} czeka na płatność</h2>
      )}
      {payButton}
      <p className="text-xs text-[#6a5459]">BLIK, szybki przelew, karta, Google Pay lub Apple Pay.</p>
    </section>
  );
}
