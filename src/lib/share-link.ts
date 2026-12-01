import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_CONFIG } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

/**
 * Links the buyer sends to the person celebrating: a public page with just the film
 * (no price, no order details) and a ready text for SMS / WhatsApp.
 *
 * The code is the order id (22 base64url chars) plus a 10-char HMAC, so it needs no
 * database column and cannot be guessed from the id. The key is SHARE_LINK_SECRET, or a
 * label-separated derivation of the service key that is already set wherever mail is sent.
 */

function key(): string {
  const secret = process.env.SHARE_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Brak SHARE_LINK_SECRET (lub SUPABASE_SERVICE_ROLE_KEY) do podpisu linków.");
  return secret;
}

const sign = (id: string) => createHmac("sha256", key()).update(`film-share:${id}`).digest("base64url").slice(0, 10);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function shareCode(orderId: string): string {
  if (!UUID.test(orderId)) throw new Error("Nieprawidłowy identyfikator zamówienia.");
  const id = Buffer.from(orderId.replace(/-/g, ""), "hex").toString("base64url");
  return `${id}${sign(orderId.toLowerCase())}`;
}

/** The order id of a valid code, otherwise null. */
export function orderIdFromShareCode(code: string): string | null {
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) return null;
  const hex = Buffer.from(code.slice(0, 22), "base64url").toString("hex");
  if (hex.length !== 32) return null;
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(code.slice(22));
  return expected.length === given.length && timingSafeEqual(expected, given) ? id : null;
}

/** Site address for links sent to people: always https outside local development. */
const site = () => {
  const url = APP_CONFIG.siteUrl.replace(/\/$/, "");
  return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(url) ? url : url.replace(/^http:\/\//i, "https://");
};

/** Public film page (what the celebrating person opens). */
export const filmUrl = (orderId: string) => `${site()}/f/${shareCode(orderId)}`;
/** Page that opens the phone's SMS app with the wishes and the film link. */
export const sendSmsUrl = (orderId: string) => `${site()}/wyslij/${shareCode(orderId)}`;

/** Wishes with the film link, e.g. "Wszystkiego najlepszego z okazji imienin! 🎉 …". */
export function shareMessage(
  order: Pick<OrderRecord, "id" | "cardLines" | "lyricsResult" | "recipientName">,
  url = filmUrl(order.id)
): string {
  const occasion = order.cardLines?.occasion?.trim();
  const title = order.lyricsResult?.title?.trim();
  const sender = order.cardLines?.sender?.trim();
  return [
    `Wszystkiego najlepszego${occasion ? ` ${occasion}` : ""}! 🎉`,
    title ? `Mamy dla Ciebie piosenkę z teledyskiem: „${title}” 🎶` : "Mamy dla Ciebie piosenkę z teledyskiem 🎶",
    url,
    sender ? `– ${sender[0].toLocaleUpperCase("pl")}${sender.slice(1)}` : "",
  ].filter(Boolean).join("\n");
}

export const whatsappHref = (body: string) => `https://wa.me/?text=${encodeURIComponent(body)}`;
