"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MusicalNoteIcon, InformationCircleIcon } from "@heroicons/react/24/outline";
import { pollOrderStatus } from "./OrderStatusClient";
import type { Perk } from "@/lib/perks-test";
import { PreviewPlayer } from "./PreviewPlayer";
import { StripeEmbeddedPayment } from "./StripeEmbeddedPayment";

/** Time scale of the progress bar: the song is usually ready 100–120 s after the order, when the
 *  bar is near 90%; it moves fast at first and never stops before the end. */
const PROGRESS_SCALE_MS = 50_000;
/** When the bar reaches 90% (about 115 s). */
const PROGRESS_90_MS = PROGRESS_SCALE_MS * Math.log(10);

/**
 * The bar's percent at `elapsed` ms: fast at first, 90% at about 115 s, then ever slower towards
 * 100% without reaching it (95% a minute later, 99% after about 10 minutes), so a slow song still
 * shows the bar moving.
 */
export function songProgress(elapsed: number): number {
  const t = Math.max(0, elapsed);
  const p = t < PROGRESS_90_MS
    ? 100 * (1 - Math.exp(-t / PROGRESS_SCALE_MS))
    : 100 - 10 / (1 + (t - PROGRESS_90_MS) / 60_000);
  return Math.min(99.99, Math.max(4, p));
}

/** The percent shown next to the bar, always with two decimals so it keeps moving: "12,37%". */
export function formatSongProgress(progress: number): string {
  return `${(Math.floor(progress * 100) / 100).toFixed(2).replace(".", ",")}%`;
}

/** The heading above the bar while the song is recorded: the next one every 9 s, the last one stays. */
export const RECORDING_HEADLINES = [
  "Nagrywamy Twoją piosenkę…",
  "Szukamy idealnej melodii…",
  "Dobieramy instrumenty do nastroju…",
  "Nadajemy piosence charakter…",
  "Dopasowujemy barwę głosu…",
  "Łączymy słowa z muzyką…",
  "Twoja piosenka nabiera życia…",
  "Dopracowujemy brzmienie…",
  "Miksujemy wokal z muzyką…",
  "Dodajemy ostatnie muzyczne akcenty…",
  "Dopieszczamy każdą nutę…",
  "Jeszcze chwila i zabrzmi Twoja piosenka…",
  "Szlifujemy ostatnie dźwięki…",
];
export const HEADLINE_EVERY_MS = 9_000;

export function recordingHeadline(elapsed: number): string {
  const i = Math.min(RECORDING_HEADLINES.length - 1, Math.floor(Math.max(0, elapsed) / HEADLINE_EVERY_MS));
  return RECORDING_HEADLINES[i];
}
/** The price and the button wait for the first 30 s of the song, but never longer than this. */
const PRICE_AFTER_MS = 180_000;

/**
 * The page right after "Zamawiam" (and after coming back from the payment): the song is being
 * recorded, the payment button is there from the first second, and the first 30 s of the song
 * show up as soon as they are ready. The page refreshes itself until then, and once paid.
 */
export function SongPreviewOffer({ token, perks: perkList, forWhom, summary, previewUrl, previewAltUrl, chosenVersion, fromReminder, demoVideo, photoCard, photoCardPending, ownCard, ownCardPending, preparing, startedAt, payUrl, payuUrl, price, publicFilm, canPublish, expired, stripeKey, openPayment, methods }: {
  token: string;
  /** The perks this order sees (A/B test, lib/perks-test). */
  perks: Perk[];
  /** Unpaid for 48 hours: switched off, the song deleted. */
  expired: boolean;
  /** The film goes on our YouTube channel (the customer agreed): it can be shared with a link. */
  publicFilm: boolean;
  /** The consent to publish can be given here (none for a film with photos, already given with the concert). */
  canPublish: boolean;
  /** "dla Janusza" or "dla: Brajan". */
  forWhom: string;
  /** What was ordered, shown above the payment button. */
  summary: { recipient: string; occasion: string; mood: string | null; photoExtra?: string | null };
  previewUrl: string | null;
  /**
   * The clip of the song's second variant ("Wersja 2"): offered only in the payment reminder
   * (it opens this page with ?wersja=2), so a customer who liked the first one decides at once.
   */
  previewAltUrl?: string | null;
  /** The version the customer listened to last (its variant goes into the film). */
  chosenVersion?: 1 | 2;
  /** Opened from the reminder's "Posłuchaj drugiej wersji": the second version is ready to play. */
  fromReminder?: boolean;
  /** Our demo film behind the sample (from 7.12.2026); null: the gift picture. */
  demoVideo?: { src: string; poster: string } | null;
  /** "Karta ze zdjęcia": the customer's own card (with the recipient's face) instead of the demo film. */
  photoCard?: string | null;
  /** The photo card is still being drawn: the page refreshes when it is ready. */
  photoCardPending?: boolean;
  /** The customer's own card (no photo), drawn before payment: shown still instead of the demo film. */
  ownCard?: string | null;
  /** That card is being drawn (the page refreshes when it is ready). */
  ownCardPending?: boolean;
  /** The song is being made (or about to be). */
  preparing: boolean;
  /** When the order was placed (ms), for the progress bar. */
  startedAt: number;
  payUrl: string;
  /** PayU next to Stripe: a second way to pay (bank transfers, PayU's BLIK) on PayU's page. */
  payuUrl?: string | null;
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
  /** The funnel (play, seconds heard, pay tap): fire and forget, survives leaving the page. */
  const tell = useCallback((event: "play" | "heard" | "pay", seconds?: number) => {
    void fetch(`/api/orders/${token}/preview-event`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, seconds }), keepalive: true,
    }).catch(() => {});
  }, [token]);
  // The consent to publish the film, asked only once the customer hears the clip.
  const [publish, setPublish] = useState(publicFilm);
  const togglePublish = (allow: boolean) => {
    setPublish(allow);
    void fetch(`/api/orders/${token}/preview-event`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "publish", allow }), keepalive: true,
    }).then((r) => { if (r.status === 409) setPublish(!allow); }).catch(() => setPublish(!allow));
  };
  const [version, setVersion] = useState<1 | 2>(previewAltUrl && (fromReminder || chosenVersion === 2) ? 2 : 1);
  /** Switched by the customer: the new version starts playing at once. */
  const [switched, setSwitched] = useState(false);
  const chooseVersion = (v: 1 | 2) => {
    if (v === version) return;
    setVersion(v);
    setSwitched(true);
  };
  // The version the customer plays goes into the film: the one heard last wins.
  const listen = useCallback((event: "play" | "heard", seconds?: number) => {
    tell(event, seconds);
    if (event === "play" && previewAltUrl) {
      void fetch(`/api/orders/${token}/preview-event`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "version", version }), keepalive: true,
      }).catch(() => {});
    }
  }, [tell, previewAltUrl, token, version]);
  const startPayment = () => {
    tell("pay");
    setPayError(null);
    setPaying(true);
    requestAnimationFrame(() => document.getElementById("platnosc")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // PayU next to Stripe: an equal payment option in a frame like Stripe's, leading to PayU's page.
  // In Stripe's open form it stands among the methods, above "Zapłać" (only after the tap).
  const payuOption = payuUrl ? (
    <a href={payuUrl} onClick={() => tell("pay")}
      className="group flex items-center gap-4 rounded-xl border border-[#e8d4c6] bg-[#fcf6f0] px-4 py-3.5 text-[#38282a] no-underline transition-colors hover:border-[#b66a19] hover:bg-[#fffaf5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b66a1966]">
      <span aria-hidden="true" className="flex h-9 w-14 shrink-0 items-center justify-center rounded-lg bg-[#a6c307] text-sm font-extrabold tracking-tight text-white">PayU</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-semibold">Zapłać z PayU</span>
        <span className="text-xs text-[#6a5459]">Szybki przelew z Twojego banku (mBank, PKO, ING…)</span>
      </span>
      <span aria-hidden="true" className="text-lg text-[#66102a] transition-transform group-hover:translate-x-0.5">→</span>
    </a>
  ) : null;
  const waiting = !expired && !previewUrl && preparing;
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [waiting]);

  // Every 3 s while recording (6 s after): the clip is ready or won't come, or the order was paid (e.g. back
  // from the payment page with the browser's back button): show the page again with it.
  useEffect(() => pollOrderStatus(token, (s) => {
    if (s.paymentStatus !== "pending" || (waiting && (s.previewReady || s.previewSkipped)) || ((photoCardPending || ownCardPending) && s.photoCardReady)) router.refresh();
  }, waiting || photoCardPending || ownCardPending ? 3000 : 6000), [token, router, waiting, photoCardPending, ownCardPending]);

  // The customer hears their song first and sees the price under it. Without a clip (none is
  // made, it failed, or it takes over 3 minutes) or with the reminder's payment link: at once.
  const showOffer = !waiting || paying || Boolean(openPayment) || now - startedAt >= PRICE_AFTER_MS;
  const progress = songProgress(now - startedAt);
  const headline = recordingHeadline(now - startedAt);
  const payLabel = `Odbierz piosenkę za ${price}`;
  // Outlined only: the filled "Odbierz piosenkę" stays the one main button.
  const versionClass = (active: boolean) => `inline-flex items-center justify-center rounded-full border-2 px-5 py-2 text-sm font-bold transition-colors ${active ? "border-[#66102a] bg-[#fbeee9] text-[#66102a]" : "border-[#d6a35c] bg-transparent text-[#66102a] hover:border-[#66102a]"}`;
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
        {summary.photoExtra && <><dt className="text-[#6a5459]">Dodatek</dt><dd className="font-semibold">karta ze zdjęciem (+{summary.photoExtra})</dd></>}
      </dl>
      {/* The price stands on the button; the total shows here once the payment form is open. */}
      {paying && (
        <p className="mt-3 flex items-baseline justify-between border-t border-[#e8d4c6] pt-3 text-[#66102a]">
          <span className="font-semibold">Do zapłaty</span><span className="text-xl font-bold">{price}</span>
        </p>
      )}
    </div>
  );

  // What the customer gets, to read while the song is being recorded.
  const perks = (
    <ul className="list-disc space-y-2 pl-5 text-[15px] leading-snug text-[#38282a] marker:text-[#b66a19]">
      {/* The one-link perk only when the film goes on our channel (it plays from there at once). */}
      {perkList.filter((p) => publish || !p.link).map((p) => <li key={p.lead}><strong>{p.lead}</strong> {p.text}</li>)}
    </ul>
  );

  if (expired) {
    return (
      <section className="space-y-3 sm:rounded-2xl sm:border sm:border-[#e8d4c6] sm:bg-[#fffaf5] sm:p-6">
        <h2 className="font-serif text-2xl font-semibold text-[#66102a]">To zamówienie wygasło</h2>
        <p className="text-[15px] leading-snug text-[#38282a]">
          Nie otrzymaliśmy płatności w ciągu 48 godzin, więc piosenka {forWhom} została usunięta. Możesz zamówić nową w kilka minut.
        </p>
        <Link href="/#zamow" className="inline-flex items-center justify-center rounded-full bg-[#66102a] px-7 py-3.5 text-base font-bold text-[#fffaf3] no-underline hover:bg-[#7d1734]">
          Stwórz piosenkę od nowa →
        </Link>
      </section>
    );
  }

  return (
    <section id="odsluch" aria-labelledby="odsluch-title" className="scroll-mt-4 space-y-4 sm:rounded-2xl sm:border-2 sm:border-[#d6a35c] sm:bg-[#fffaf5] sm:p-6">
      {previewUrl ? (
        <>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9a5922]">Twoja piosenka już powstała <MusicalNoteIcon className="h-4 w-4" aria-hidden="true" /></p>
            <h2 id="odsluch-title" className="mt-2 font-serif text-xl font-semibold sm:text-2xl text-[#66102a]">
              {previewAltUrl && version === 2 ? "Posłuchaj drugiej wersji swojej piosenki" : "Posłuchaj początku swojej piosenki"}
            </h2>
          </div>
          {previewAltUrl && (
            <div className="space-y-2 text-center">
              <p className="text-[15px] leading-snug text-[#38282a]">Nagraliśmy dla Ciebie dwie wersje. Posłuchaj obu i wybierz ulubioną – <strong className="text-[#66102a]">dostaniesz tę, której słuchasz.</strong></p>
              <div role="group" aria-label="Wersja piosenki" className="flex justify-center gap-2">
                {([1, 2] as const).map((v) => (
                  <button key={v} type="button" onClick={() => chooseVersion(v)} aria-pressed={version === v} className={versionClass(version === v)}>
                    {version === v ? "♪ " : ""}Wersja {v}
                  </button>
                ))}
              </div>
            </div>
          )}
          <PreviewPlayer key={version} autoPlay={switched} src={version === 2 && previewAltUrl ? previewAltUrl : previewUrl} video={ownCard ? undefined : demoVideo ?? undefined} card={photoCard ?? ownCard ?? undefined} still={!photoCard && Boolean(ownCard)} title={`Piosenka ${forWhom}`} labelledBy="odsluch-title" onListen={listen} />
          {photoCard ? (
            <p className="-mt-1 text-center text-[15px] leading-snug text-[#38282a]">
              <strong className="text-[#66102a]">To Twoja karta ze zdjęcia.</strong> W teledysku ożyje: uśmiechy, płomienie świeczek i balony w ruchu.
            </p>
          ) : photoCardPending ? (
            <p className="-mt-1 text-center text-sm text-[#6a5459]">Rysujemy kartę z Twoim zdjęciem – pojawi się tutaj za chwilę.</p>
          ) : ownCard ? (
            <p className="-mt-1 text-center text-[15px] leading-snug text-[#38282a]">
              <strong className="text-[#66102a]">To Twoja karta do teledysku.</strong> W gotowym filmie ożyje razem z piosenką.
            </p>
          ) : ownCardPending ? (
            <p className="-mt-1 text-center text-sm text-[#6a5459]">Rysujemy Twoją kartę do teledysku – pojawi się tutaj za chwilę.</p>
          ) : demoVideo && (
            <p className="-mt-1 flex items-start gap-2 rounded-xl border border-[#ead2c4] bg-[#fbeee9] px-3.5 py-2.5 text-sm leading-snug text-[#66102a]">
              <InformationCircleIcon className="mt-px h-5 w-5 flex-none" aria-hidden="true" />
              <span><strong>To film demo.</strong> Gotowy teledysk powstaje indywidualnie, więc może różnić się od tej wersji.</span>
            </p>
          )}
          <p className="text-center text-lg leading-snug text-[#38282a] sm:text-xl">
            To pierwsze 30 sekund – wyszło świetnie! <strong className="text-[#66102a]">Odbierz piosenkę i teledysk, jeśli też Ci się podoba.</strong>
          </p>
          {perks}
        </>
      ) : waiting ? (
        <>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Zamówienie przyjęte</p>
            <h2 id="odsluch-title" className="mt-2 font-serif text-xl font-semibold sm:text-2xl text-[#66102a]">
              <MusicalNoteIcon className="mr-1.5 inline-block h-5 w-5 -translate-y-0.5 sm:h-6 sm:w-6 text-[#b66a19]" aria-hidden="true" />
              <span key={headline} className="headline-in">{headline}</span>
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f0e0d2]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label="Nagrywanie piosenki">
              <div className="h-full rounded-full bg-[#b66a19] transition-[width] duration-500 ease-linear" style={{ width: `${progress}%` }} />
            </div>
            <span className="min-w-[4.75rem] shrink-0 text-right text-sm font-bold tabular-nums text-[#66102a]" aria-hidden="true">{formatSongProgress(progress)}</span>
          </div>
          {(photoCard || ownCard) && (
            <figure className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed, private storage URL */}
              <img src={photoCard || ownCard || ""} alt={`Karta ${forWhom}`} className="aspect-video w-full rounded-[18px] object-cover shadow-[0_10px_28px_#5a142640]" />
              <figcaption className="text-center text-[15px] text-[#38282a]"><strong className="text-[#66102a]">{photoCard ? "Twoja karta ze zdjęcia jest gotowa!" : "Twoja karta do teledysku jest gotowa!"}</strong> W teledysku ożyje.</figcaption>
            </figure>
          )}
          <p className="text-[15px] leading-snug text-[#38282a]">
            Za 1–2 minuty usłyszysz tutaj jej początek (strona odświeży się sama). Po odsłuchu odbierzesz całą piosenkę
            z teledyskiem, a pliki przyjdą e-mailem, zwykle w kilka minut.
          </p>
          {perks}
        </>
      ) : (
        // No clip for this order (none made, or it failed): what happens next and what they get.
        <>
          <p id="odsluch-title" className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Zamówienie przyjęte</p>
          <p className="text-[15px] leading-snug text-[#38282a]">
            Po płatności od razu nagramy całą piosenkę i złożymy teledysk z dedykacją. Pliki przyjdą e-mailem, zwykle w kilka minut.
          </p>
          {perks}
        </>
      )}
      {/* The summary stands right above the button that places the order with an obligation to pay:
          above "Zapłać" in our form, or above the button to the payment site when there is no form. */}
      {showOffer && (paying || !stripeKey) && orderSummary}
      {/* The consent to publish: right above the button, once the customer has heard the clip. */}
      {showOffer && canPublish && previewUrl && (
        <label className="flex items-start gap-2.5 rounded-xl border border-[#ead2c4] bg-[#fffaf5] px-3.5 py-3 text-sm leading-snug text-[#38282a]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 flex-none accent-[#66102a]" checked={publish} onChange={(e) => togglePublish(e.target.checked)} />
          <span><b className="text-[#66102a]">Chcę, żeby mój teledysk był dodatkowo udostępniony w mediach społecznościowych StoLatCi.pl (nieobowiązkowe)</b>: cały na YouTube i Facebooku, a jego fragmenty na YouTube, Instagramie, Facebooku i TikToku. W filmie mogą pojawić się imię, dedykacja i inne informacje wpisane w formularzu.</span>
        </label>
      )}
      {!showOffer ? null : stripeKey && paying && !payError ? (
        // The payment form right here: no jump to a payment site.
        <StripeEmbeddedPayment publishableKey={stripeKey} token={token} payLabel="Zapłać" onError={onPayError} extraOption={payuOption} />
      ) : (
        <>
          {payError && <p role="alert" className="rounded-xl border border-[#e8b4b4] bg-[#fff1f1] p-3 text-sm text-[#8a1c1c]">{payError}</p>}
          {/* Right under the summary, on a phone too: the customer sees the button with the order. */}
          {stripeKey
            ? <button type="button" onClick={startPayment} className={`${payClass} flex sm:inline-flex`}>{payLabel} →</button>
            : <a href={payUrl} onClick={() => tell("pay")} className={`${payClass} flex sm:inline-flex`}>{payLabel} →</a>}
          <p className="text-xs text-[#6a5459]">{methods}</p>
          {/* With Stripe's form PayU waits inside it (after the tap); here only without that form or when it failed. */}
          {(!stripeKey || payError) && payuOption}
        </>
      )}
      {/* A way out if our payment form fails: only once it is open. */}
      {showOffer && stripeKey && (paying || payError) && (
        <p className="text-xs text-[#6a5459]">
          Problem z płatnością? <a href={`${payUrl}&hosted=1`} className="underline text-[#66102a]">Zapłać na stronie operatora płatności</a>.
        </p>
      )}
    </section>
  );
}
