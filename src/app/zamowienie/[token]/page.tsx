import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/marketing/Header";
import { Footer } from "@/components/marketing/Footer";
import { OrderStatusClient } from "@/components/order/OrderStatusClient";
import { hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";
import { formatPricePln } from "@/lib/config";
import { confirmCheckoutSession } from "@/lib/payments";
import { signedStorageUrl } from "@/lib/storage";
import type { OrderMedia } from "@/components/order/OrderStatusClient";

export const metadata: Metadata = {
  title: "Status zamówienia",
  robots: { index: false, follow: false },
};

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { token } = await params;
  const { session_id: sessionId } = await searchParams;
  let order = await orderStore.findByTokenHashAsync(hashToken(token));
  if (order && sessionId && order.paymentStatus === "pending") {
    order = await confirmCheckoutSession(order, sessionId, token);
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
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 bg-navy-bokeh py-12 text-white">
        <div className="max-w-3xl w-[92%] mx-auto rounded-2xl border border-[#d8b06a]/50 bg-[#081725]/90 p-6 sm:p-8 shadow-2xl">
          {!safeOrder ? (
            <div className="text-center space-y-4">
              <h1 className="text-2xl font-extrabold text-[#ffe0a2]">
                Nie znaleziono zamówienia
              </h1>
              <p className="text-sm text-white/80">
                Link może być nieprawidłowy lub zamówienie wygasło.
              </p>
              <Link href="/" className="btn-gold px-6 py-2.5 text-sm">
                Wróć na stronę główną
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#d8b06a] font-bold">
                    Prywatna strona zamówienia
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                    Piosenka dla: {safeOrder.recipientName}
                  </h1>
                </div>
                <span className="rounded-full bg-[#122a45] border border-[#d8b06a]/50 px-3.5 py-1 text-xs font-bold text-[#ffe0a2]">
                  {formatPricePln(safeOrder.amountGrosze)}
                </span>
              </div>

              <OrderStatusClient token={token} initialOrder={safeOrder} media={media} />
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
