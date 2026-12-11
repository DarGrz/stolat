import type { Metadata } from "next";
import { offersSecondVersion } from "@/lib/song-versions";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GiftIcon } from "@heroicons/react/24/outline";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";
import { OrderStatusClient } from "@/components/order/OrderStatusClient";
import { ReviewRotator } from "@/components/order/ReviewRotator";
import { PERK_VARIANTS, perksVariantFor } from "@/lib/perks-test";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { formatPricePln, PHOTO_EXTRA_GROSZE, LEGAL_ADDRESS, LEGAL_ENTITY, OWN_CARD_BEFORE_PAYMENT } from "@/lib/config";
import { confirmCheckoutSession, confirmPayUPayment } from "@/lib/payments";
import { signedStorageUrl } from "@/lib/storage";
import { embeddedStripeKey, payuAlongside } from "@/lib/payment-session";
import { paymentMethodsLabel } from "@/lib/payment-methods";
import { pendingCookieName } from "@/lib/checkout-confirmation";
import { SongPreviewOffer } from "@/components/order/SongPreviewOffer";
import type { OrderMedia } from "@/components/order/OrderStatusClient";
import { ENSEMBLE_MOTIFS } from "@/types/order";
import { wizardArt } from "@/components/generator/wizard-art";
import { isChristmasSong } from "@/lib/christmas-song";

// Returning from Stripe can confirm the payment and start production inside this request.
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Status zamówienia",
  robots: { index: false, follow: false },
};

const MOOD_LABELS: Record<string, string> = { wesola: "Wesoła", zabawna: "Zabawna", wzruszajaca: "Wzruszająca", uroczysta: "Uroczysta" };

/** From 7.12.2026 (Warsaw time) the sample plays over our demo film: the song card for the first
 *  30 s (the customer's own song is heard), then the ad for the full song and film. The card
 *  follows the customer's choice: Santa, the characters (singers, the Three Kings) with a singing
 *  duet, the highlander band with its own film, other musicians with a brass band, everything
 *  else the Christmas tree. A solemn or moving song has the classic card (as in production, see
 *  cardStyleFor), so it sees the classic version of the same film. */
const DEMO_VIDEO_FROM = Date.parse("2026-12-07T00:00:00+01:00");

/** Musicians with a demo film of their own (public/video/demo-zamowienie-<file>.mp4). */
const OWN_DEMO_FILMS: Record<string, string> = {
  mikolaj: "mikolaj", gorale: "gorale", orkiestra_gornicza: "gornicza", folk: "folk", akordeon: "akordeon", lata80: "lata80", lata60: "lata60", trzej_krolowie: "krolowie",
};

/**
 * The demo film of the order's choice. Christmas, Santa, the Three Kings, characters and musicians keep
 * their films (as live on 2026-12-11); from that evening birthdays (cake, balloons, surprise), name days
 * and apologies have their own films with scenes of moved people aged 40–60 looking at a phone.
 * Anything else keeps the Christmas tree film, as before.
 */
function demoFilmFor(motif: string | undefined, christmas: boolean, occasionType: string, customOccasion?: string): string {
  if (motif && OWN_DEMO_FILMS[motif]) return OWN_DEMO_FILMS[motif];
  if (motif && ["mezczyzna", "kobieta", "duet", "zespol"].includes(motif)) return "postacie";
  if (motif && (ENSEMBLE_MOTIFS as readonly string[]).includes(motif)) return "muzycy";
  if (christmas || motif === "choinka") return "choinka";
  if (/przeprosin/i.test(customOccasion ?? "")) return "przeprosiny";
  if (motif === "niespodzianka") return "niespodzianka";
  if (occasionType === "imieniny") return "imieniny";
  if (motif === "balony") return "balony";
  if (motif === "roze") return "roze";
  if (occasionType === "urodziny" || motif === "tort") return "tort";
  return "choinka";
}

/** Without a fitting demo film (anniversaries, apologies, other occasions): the order form's picture, still. */
function demoCardFor(order: { occasionType: string; customOccasion?: string; motif?: { kind?: string } }): string {
  const occasion = order.occasionType === "urodziny" ? "Urodziny" : order.occasionType === "imieniny" ? "Imieniny" : "Inna okazja";
  return wizardArt({ step: 1, motifStep: 0, occasion, customOccasion: order.customOccasion ?? "", motif: order.motif?.kind ?? "", christmasPick: false, characters: false });
}

function demoVideoFor(motif: string | undefined, mood: string | undefined, christmas: boolean, occasionType: string, customOccasion?: string): { src: string; poster: string } | null {
  if (Date.now() < DEMO_VIDEO_FROM) return null;
  const base = demoFilmFor(motif, christmas, occasionType, customOccasion);
  const classic = mood === "uroczysta" || mood === "wzruszajaca";
  const film = `${base}${classic ? "-klasyczna" : ""}`;
  return { src: `/video/demo-zamowienie-${film}.mp4`, poster: `/video/demo-zamowienie-${film}.jpg` };
}

/** The order was placed less than `ms` ago (a fresh order whose song may start any moment). */

function placedWithin(createdAt: string, ms: number): boolean {
  return Date.now() - new Date(createdAt).getTime() < ms;
}

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ session_id?: string; zaplac?: string; wersja?: string }>;
}) {
  const { token } = await params;
  const { session_id: sessionId, zaplac, wersja } = await searchParams;
  let order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (order && sessionId && /^cs_[A-Za-z0-9_]+$/.test(sessionId)
    && (await cookies()).has(pendingCookieName(sessionId))) {
    redirect(`/api/checkout/complete?session_id=${encodeURIComponent(sessionId)}`);
  }
  if (order && sessionId && order.paymentStatus === "pending") {
    order = await confirmCheckoutSession(order, sessionId, token);
  }
  // A PayU bank transfer may complete after the customer came back: ask PayU on each visit.
  if (order && order.paymentStatus === "pending" && order.jobIds?.payu) {
    order = await confirmPayUPayment(order).catch((error: unknown) => {
      console.error("[payu] order page check failed:", error);
      return order!;
    });
  }

  let media: OrderMedia | null = null;
  if (order?.productionState === "completed" || order?.assets?.video16x9) {
    const day = 60 * 60 * 24;
    const fileBase = `Sto-lat-${order.recipientName}`.replace(/[^\p{L}\p{N}-]+/gu, "-");
    const [videoUrl, mp3Url, thumbnailUrl, previewUrl] = await Promise.all([
      order.assets?.video16x9 ? signedStorageUrl(order.assets.video16x9, day, `${fileBase}.mp4`) : null,
      order.assets?.mp3 ? signedStorageUrl(order.assets.mp3, day, `${fileBase}.mp3`) : null,
      order.assets?.card16x9 ? signedStorageUrl(order.assets.card16x9, day) : null,
      order.assets?.audioPreview ? signedStorageUrl(order.assets.audioPreview, day) : null,
    ]);
    const ytId = order.youtubeResult?.videoId;
    media = {
      videoUrl,
      mp3Url,
      previewUrl,
      thumbnailUrl: thumbnailUrl ?? (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null),
      youtubeUrl: order.youtubeResult?.url ?? null,
    };
  }

  // Unpaid: the first 30 s of the song made before payment, and the way back to the payment.
  const pendingPreview = order && order.paymentStatus === "pending" && !order.createdByAdmin
    ? {
        previewUrl: order.assets?.audioPreview ? await signedStorageUrl(order.assets.audioPreview, 60 * 60 * 24).catch(() => null) : null,
        // "Wersja 2" only from the payment reminder (the link with ?wersja=2), or once opened that way.
        previewAltUrl: order.assets?.audioPreviewAlt && order.songPreview?.versions && offersSecondVersion(order.id)
          && (wersja === "2" || Boolean(order.songPreview.chosenVersion)) ? await signedStorageUrl(order.assets.audioPreviewAlt, 60 * 60 * 24).catch(() => null) : null,
        chosenVersion: order.songPreview?.chosenVersion ?? 1,
        fromReminder: wersja === "2",
        preparing: process.env.SONG_PREVIEW !== "false" && !order.songPreview?.skipped && (order.songPreview?.attempts ?? 0) < 3
          && (Boolean(order.musicJob || order.songPreview?.startedAt) || placedWithin(order.createdAt, 10 * 60 * 1000)),
        startedAt: new Date(order.createdAt).getTime(),
        publicFilm: order.allowPublicDistribution,
        canPublish: !order.photo && !order.concert,
        demoVideo: demoVideoFor(order.motif?.kind, order.mood, isChristmasSong(order), order.occasionType, order.customOccasion),
        demoCard: demoCardFor(order),
        // "Karta ze zdjęcia": the customer's own card instead of the demo film (being made: shown when ready).
        photoCard: order.assets?.photoCard ? await signedStorageUrl(order.assets.photoCard, 60 * 60 * 24).catch(() => null) : null,
        photoCardPending: Boolean(order.photo?.recipient && !order.assets?.photoCard && (order.photo.cardAttempts ?? 0) < 2 && !order.songPreview?.skipped
          && placedWithin(order.createdAt, 15 * 60 * 1000)),
        // The customer's own card (no photo): shown still instead of the demo film once drawn.
        // Off (OWN_CARD_BEFORE_PAYMENT): orders whose card was already drawn show the demo clip too.
        ownCard: OWN_CARD_BEFORE_PAYMENT && order.assets?.previewCard ? await signedStorageUrl(order.assets.previewCard, 60 * 60 * 24).catch(() => null) : null,
        ownCardPending: Boolean(OWN_CARD_BEFORE_PAYMENT && !order.photo && !order.freeSong && !order.assets?.previewCard && (order.songPreview?.cardAttempts ?? 0) < 2 && !order.songPreview?.skipped
          && placedWithin(order.createdAt, 15 * 60 * 1000)),
        perks: PERK_VARIANTS[perksVariantFor(order.id)].perks,
        expired: order.fulfillmentStatus === "cancelled" || !placedWithin(order.createdAt, 48 * 60 * 60 * 1000),
        forWhom: order.nameForms ? `dla ${order.nameForms.genitive}` : `dla: ${order.recipientName}`,
        summary: {
          recipient: order.recipientName,
          occasion: order.occasionType === "urodziny" ? "Urodziny" : order.occasionType === "imieniny" ? "Imieniny" : order.customOccasion || "Bez okazji",
          mood: MOOD_LABELS[order.mood] ?? null,
          photoExtra: order.photo ? formatPricePln(PHOTO_EXTRA_GROSZE) : null,
        },
      }
    : null;

  const safeOrder = order
    ? {
        id: order.id,
        occasionType: order.occasionType,
        customOccasion: order.customOccasion,
        recipientName: order.recipientName,
        age: order.age,
        hobbies: order.hobbies,
        musicStyle: order.musicStyle,
        mood: order.mood,
        wantsInvoice: order.wantsInvoice,
        amountGrosze: order.amountGrosze,
        currency: order.currency,
        paymentStatus: order.paymentStatus,
        fulfillmentStatus: order.fulfillmentStatus,
        productionState: order.productionState,
        invoiceStatus: order.invoiceStatus,
        allowPublicDistribution: order.allowPublicDistribution,
        termsVersion: order.termsVersion,
        lyricsResult: order.lyricsResult
          ? {
              provider: order.lyricsResult.provider,
              title: order.lyricsResult.title,
              lyrics: "",
              musicPrompt: "",
              animationPrompt: "",
              mood: order.lyricsResult.mood,
            }
          : undefined,
        musicJob: order.musicJob
          ? {
              provider: order.musicJob.provider,
              providerJobId: "",
              status: order.musicJob.status,
              audioUrl: order.musicJob.audioUrl,
              licenseVersion: "",
            }
          : undefined,
        youtubeResult: order.youtubeResult,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      }
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#fcf6f0] text-[#38282a]">
      <header className="bg-[#fcf6f0] shadow-[0_2px_12px_#752b1712]">
        <nav className="mx-auto flex min-h-16 w-[91%] max-w-[1300px] items-center justify-between gap-3">
          <Link href="/" aria-label="Strona główna StoLatCi.pl" className="flex items-center gap-1 font-serif text-2xl font-semibold tracking-tight text-[#66102a] sm:text-4xl">
            <GiftIcon className="h-9 w-9 shrink-0 text-[#b66a19]" />
            <span>StoLatCi.pl</span>
          </Link>
          <Link href="/#zamow" className="rounded-full bg-gradient-to-b from-[#a53d50] via-[#74162d] to-[#510c21] px-4 py-2.5 text-center text-xs font-bold text-[#fffaf3] shadow-md hover:brightness-110 sm:px-6 sm:text-sm">
            Stwórz piosenkę
          </Link>
        </nav>
      </header>
      <main className="flex-1 bg-[radial-gradient(ellipse_at_50%_30%,#fffdfa_0%,#fcf6f0_75%)] py-8 sm:py-12">
        <div className="mx-auto w-[94%] max-w-3xl rounded-[22px] border border-[#e8d4c6] bg-gradient-to-br from-[#fffaf5] to-[#f8eee5] px-4 py-5 shadow-[0_9px_24px_#69351624] sm:p-8">
          {!safeOrder ? (
            <div className="text-center space-y-4">
              <h1 className="font-serif text-3xl font-semibold text-[#66102a]">
                Nie znaleziono zamówienia
              </h1>
              <p className="text-sm text-[#6a5459]">
                Link może być nieprawidłowy lub zamówienie wygasło.
              </p>
              <Link href="/" className="inline-flex rounded-full bg-[#74162d] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#66102a]">
                Wróć na stronę główną
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8d4c6] pb-5">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#9a5922] font-bold">
                    Prywatna strona zamówienia
                  </p>
                  <h1 className="mt-2 font-serif text-3xl font-semibold text-[#66102a] sm:text-4xl">
                    {/* Declined ("dla Marka") when we have the forms; otherwise the name as typed. */}
                    {order?.nameForms?.genitive ? `Piosenka dla ${order.nameForms.genitive}` : `Piosenka dla: ${safeOrder.recipientName}`}
                  </h1>
                </div>
                {/* Unpaid: the price stands in the summary and on the button below, not a third time here. */}
                {!pendingPreview && (
                  <span className="rounded-full border border-[#e8d4c6] bg-[#fffaf5] px-4 py-1.5 text-sm font-bold text-[#66102a]">
                    {order?.createdByAdmin ? "Bez opłaty" : formatPricePln(safeOrder.amountGrosze)}
                  </span>
                )}
              </div>

              {pendingPreview && (
                <SongPreviewOffer {...pendingPreview} token={token} payUrl={`/api/checkout/resume?t=${encodeURIComponent(token)}`} price={formatPricePln(safeOrder.amountGrosze)} stripeKey={embeddedStripeKey()} payuUrl={payuAlongside() ? `/api/checkout/resume?t=${encodeURIComponent(token)}&payu=1` : null} openPayment={zaplac === "1"} methods={await paymentMethodsLabel()} />
              )}
              {/* Unpaid: just the song and the way to get it; the status and the stages come after payment. */}
              {!pendingPreview && <OrderStatusClient token={token} initialOrder={safeOrder} media={media} />}
            </div>
          )}
        </div>
        {/* While the song is recorded: what other customers said, in its own card under the order. */}
        {pendingPreview && !pendingPreview.expired && !pendingPreview.previewUrl && pendingPreview.preparing && (
          <ReviewRotator className="mx-auto mt-5 w-[94%] max-w-3xl" />
        )}
      </main>
      <footer className="px-5 py-6 text-center text-xs text-[#6a5459]">
        <div className="mb-2 flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link href="/faq" className="hover:underline">FAQ</Link>
          <Link href="/kontakt" className="hover:underline">Kontakt</Link>
          <Link href="/regulamin" className="hover:underline">Regulamin</Link>
          <Link href="/polityka-prywatnosci" className="hover:underline">Polityka prywatności</Link>
          <CookieSettingsLink className="hover:underline" />
        </div>
        <small>{LEGAL_ENTITY.name} · {LEGAL_ADDRESS} · NIP {LEGAL_ENTITY.nip}{LEGAL_ENTITY.regon ? ` · REGON ${LEGAL_ENTITY.regon}` : ""} · CEIDG</small>
      </footer>
    </div>
  );
}
