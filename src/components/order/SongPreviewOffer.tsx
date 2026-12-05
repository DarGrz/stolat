"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pollOrderStatus } from "./OrderStatusClient";
import { StripeEmbeddedPayment } from "./StripeEmbeddedPayment";

/** Time scale of the progress bar: the song is usually ready 100–120 s after the order, when the
 *  bar is near 90%; it moves fast at first and never stops before the end. */
const PROGRESS_SCALE_MS = 50_000;
/** The price and the button wait for the first 30 s of the song, but never longer than this. */
const PRICE_AFTER_MS = 180_000;

/**
 * The page right after "Zamawiam" (and after coming back from the payment): the song is being
 * recorded, the payment button is there from the first second, and the first 30 s of the song
 * show up as soon as they are ready. The page refreshes itself until then, and once paid.
 */
export function SongPreviewOffer({ token, forWhom, summary, previewUrl, preparing, startedAt, payUrl, price, publicFilm, expired, stripeKey, openPayment, methods }: {
  token: string;
  /** Unpaid for 48 hours: switched off, the song deleted. */
  expired: boolean;
  /** The film goes on our YouTube channel (the customer agreed): it can be shared with a link. */
  publicFilm: boolean;
  /** "dla Janusza" or "dla: Brajan". */
  forWhom: string;
  /** What was ordered, shown above the payment button. */
  summary: { recipient: string; occasion: string; mood: string | null };
  previewUrl: string | null;
  /** The song is being made (or about to be). */
  preparing: boolean;
  /** When the order was placed (ms), for the progress bar. */
  startedAt: number;
  payUrl: string;
  price: string;
  /** Stripe's publishable key: the payment form opens inside this page instead of a payment site. */
  stripeKey?: string | null;
  /** Open the payment form at once (the "finish your order" link of the reminder). */
  openPayment?: boolean;
  /** What the customer can pay with, e.g. "BLIK, karta, Google Pay lub Apple Pay." */
  methods: string;
}) {
  const router = useRouter();
  const [paying, setPaying] = useState(Boolean(stripeKey && openPayment && !expired));
  const [payError, setPayError] = useState<string | null>(null);
  const onPayError = useCallback((message: string) => setPayError(message), []);
  const startPayment = () => {
    setPayError(null);
    setPaying(true);
    requestAnimationFrame(() => document.getElementById("platnosc")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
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

  // The customer hears their song first and sees the price under it. Without a clip (none is
  // made, it failed, or it takes over 3 minutes) or with the reminder's payment link: at once.
  const showOffer = !waiting || paying || Boolean(openPayment) || now - startedAt >= PRICE_AFTER_MS;
  const progress = Math.min(97, Math.max(4, 100 * (1 - Math.exp(-(now - startedAt) / PROGRESS_SCALE_MS))));
  // The price stands in the summary right above; the final button in the payment form names it.
  const payLabel = "Odbierz swoją piosenkę";
  const payClass = "w-full items-center justify-center rounded-full bg-[#66102a] px-6 py-4 text-center text-base font-bold leading-tight text-[#fffaf3] no-underline shadow-md hover:bg-[#7d1734] sm:w-auto sm:px-7 sm:text-lg";

  // The customer's own order, right above the price: they see their song, not an offer.
  const orderSummary = (
    <div className="rounded-xl border border-[#e8d4c6] bg-[#fcf6f0] p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Twoje zamówienie</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px] text-[#38282a]">
        <dt className="text-[#6a5459]">Dla</dt><dd className="font-bold text-[#66102a]">{summary.recipient}</dd>
        <dt className="text-[#6a5459]">Okazja</dt><dd className="font-semibold">{summary.occasion}</dd>
        {summary.mood && <><dt className="text-[#6a5459]">Nastrój</dt><dd className="font-semibold">{summary.mood}</dd></>}
        <dt className="text-[#6a5459]">W cenie</dt><dd className="font-semibold">elegancki teledysk z całą piosenką i dedykacją, pliki na e-mail</dd>
      </dl>
      <p className="mt-3 flex items-baseline justify-between border-t border-[#e8d4c6] pt-3 text-[#66102a]">
        <span className="font-semibold">Do zapłaty</span><span className="text-xl font-bold">{price}</span>
      </p>
    </div>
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
          Stwórz piosenkę od nowa →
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
            Za 1–2 minuty usłyszysz tutaj jej początek (strona odświeży się sama). Po odsłuchu odbierzesz całą piosenkę
            z teledyskiem, a pliki przyjdą e-mailem, zwykle w kilka minut.
          </p>
          {perks}
        </>
      ) : (
        <h2 id="odsluch-title" className="font-serif text-2xl font-semibold text-[#66102a]">Zostało tylko opłacić zamówienie</h2>
      )}
      {showOffer && orderSummary}
      {!showOffer ? null : stripeKey && paying && !payError ? (
        // The payment form right here: no jump to a payment site.
        <StripeEmbeddedPayment publishableKey={stripeKey} token={token} payLabel={`Zapłać ${price}`} onError={onPayError} />
      ) : (
        <>
          {payError && <p role="alert" className="rounded-xl border border-[#e8b4b4] bg-[#fff1f1] p-3 text-sm text-[#8a1c1c]">{payError}</p>}
          {/* On a phone the button stays at the bottom of the screen; on a computer it sits here. */}
          {stripeKey
            ? <button type="button" onClick={startPayment} className={`${payClass} hidden sm:inline-flex`}>{payLabel} →</button>
            : <a href={payUrl} className={`${payClass} hidden sm:inline-flex`}>{payLabel} →</a>}
          <p className="text-xs text-[#6a5459]">{methods}</p>
          <div className="h-20 sm:hidden" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#e8d4c6] bg-[#fffaf5]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_#69351624] backdrop-blur sm:hidden">
            {stripeKey
              ? <button type="button" onClick={startPayment} className={`${payClass} flex`}>{payLabel}</button>
              : <a href={payUrl} className={`${payClass} flex`}>{payLabel}</a>}
          </div>
        </>
      )}
      {showOffer && stripeKey && (
        <p className="text-xs text-[#6a5459]">
          Problem z płatnością? <a href={`${payUrl}&hosted=1`} className="underline text-[#66102a]">Zapłać na stronie operatora płatności</a>.
        </p>
      )}
    </section>
  );
}
