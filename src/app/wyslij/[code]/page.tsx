import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { orderStore } from "@/lib/orders-store";
import { filmUrl, orderIdFromShareCode, shareMessage, whatsappHref } from "@/lib/share-link";
import { signedStorageUrl } from "@/lib/storage";
import { SendWishes } from "./SendWishes";

/**
 * Opened from the "Wyślij SMS-em" button in the delivery e-mail: on a phone it opens the SMS
 * app with the wishes and the film link (mail apps block sms: links, so the button points
 * here); on a computer it shows the text to copy.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Wyślij życzenia z piosenką",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SendWishesPage({ params }: { params: Promise<{ code: string }> }) {
  const id = orderIdFromShareCode((await params).code);
  const order = id ? await orderStore.findByIdAsync(id) : null;
  if (!order || order.paymentStatus === "refunded") notFound();
  const message = shareMessage(order);
  const ytId = order.youtubeResult?.videoId;
  const posterUrl = order.assets?.card16x9
    ? await signedStorageUrl(order.assets.card16x9, 60 * 60 * 6)
    : ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null;
  return (
    <SendWishes
      message={message}
      whatsapp={whatsappHref(message)}
      film={{ url: filmUrl(order.id), title: order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`, posterUrl }}
    />
  );
}
