import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { orderStore } from "@/lib/orders-store";
import { filmUrl, orderIdFromShareCode, shareMessage } from "@/lib/share-link";
import { SendWishes } from "./SendWishes";

/**
 * Opened from "Wyślij życzenia z teledyskiem" in the delivery e-mail: the wishes with the
 * YouTube link in a frame and one big button that copies them, to paste into an SMS, a
 * messenger or an e-mail (mail apps cannot copy, so the button points here).
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Wyślij życzenia z teledyskiem",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SendWishesPage({ params }: { params: Promise<{ code: string }> }) {
  const id = orderIdFromShareCode((await params).code);
  const order = id ? await orderStore.findByIdAsync(id) : null;
  if (!order || order.paymentStatus === "refunded") notFound();
  // The YouTube link shows a video preview in SMS and messengers; our film page as a fallback.
  const watchUrl = order.youtubeResult?.url || filmUrl(order.id);
  return (
    <SendWishes
      message={shareMessage(order, watchUrl)}
      watchUrl={watchUrl}
      title={order.lyricsResult?.title || `Sto lat, ${order.recipientName}!`}
    />
  );
}
