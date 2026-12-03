import { createHash } from "crypto";
import { APP_CONFIG } from "@/lib/config";
import { purchaseEventId } from "@/lib/checkout-confirmation";
import { META_PIXEL_ID } from "@/lib/meta-pixel";
import type { OrderRecord } from "@/types/order";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * The Purchase event as Meta's Conversions API expects it. The event id is the same as the
 * browser Pixel's, so Meta counts the purchase once when both arrive.
 */
export function metaPurchasePayload(order: OrderRecord, now = Date.now()) {
  const visitor = order.visitor;
  return {
    data: [{
      event_name: "Purchase",
      event_time: Math.floor(now / 1000),
      event_id: purchaseEventId(order.id),
      action_source: "website",
      event_source_url: `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/`,
      user_data: {
        em: [sha256(order.email.trim().toLowerCase())],
        external_id: [sha256(order.id)],
        ...(visitor?.ip ? { client_ip_address: visitor.ip } : {}),
        ...(visitor?.userAgent ? { client_user_agent: visitor.userAgent } : {}),
        ...(visitor?.fbc ? { fbc: visitor.fbc } : {}),
        ...(visitor?.fbp ? { fbp: visitor.fbp } : {}),
      },
      custom_data: { value: order.amountGrosze / 100, currency: order.currency || "PLN" },
    }],
    ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
  };
}

/** Whether a paid order is reported to Meta: a customer's order with marketing consent. */
export function reportsToMeta(order: OrderRecord): boolean {
  return Boolean(order.visitor?.marketing) && !order.createdByAdmin && !/@example\.com$/i.test(order.email);
}

/**
 * Reports a paid order to Meta from the server, so the purchase counts for the ad even when
 * the browser event is lost (in-app browser, blocker, the customer closing the page).
 * Best effort: never throws. Needs the Conversions API token (Events Manager → the Pixel → Settings) in META_CAPI_TOKEN or FACEBOOK_PIXEL_STOLATCI.
 */
export async function sendMetaPurchase(order: OrderRecord): Promise<void> {
  const token = process.env.META_CAPI_TOKEN || process.env.FACEBOOK_PIXEL_STOLATCI;
  if (!token || !reportsToMeta(order)) return;
  try {
    const response = await fetch(`https://graph.facebook.com/v21.0/${META_PIXEL_ID}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(metaPurchasePayload(order)),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) console.error("[meta] CAPI purchase failed:", order.id, response.status, (await response.text()).slice(0, 300));
  } catch (error) {
    console.error("[meta] CAPI purchase error:", order.id, error);
  }
}
