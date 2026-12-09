import { APP_CONFIG, formatPricePln } from "@/lib/config";
import { offersSecondVersion } from "@/lib/song-versions";
import { orderStore } from "@/lib/orders-store";
import { decryptSecret } from "@/lib/security/crypto";
import { deleteFromStorage } from "@/lib/storage";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendPaymentReminderEmail } from "@/services/email/email-service";
import type { OrderRecord } from "@/types/order";

/**
 * Up to three e-mails to customers who filled the form but did not pay: 1 hour after the order
 * (with the first 30 s of the song when ready), about a day later, and a "last chance" before
 * the order is switched off 48 hours after it was placed (expireUnpaidOrders). Never at night
 * (22:00–8:00 Warsaw time: sent in the morning instead), at least 6 hours apart. Skipped when the
 * same e-mail has since paid or placed a newer order.
 */
export const REMINDER_AFTER_MS = [1, 20, 36].map((h) => h * 60 * 60 * 1000);
export const EXPIRE_AFTER_MS = 48 * 60 * 60 * 1000;
const MIN_GAP_MS = 6 * 60 * 60 * 1000;

export function isQuietHour(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 22 || hour < 8;
}

/** Reminders already sent (orders from before the count: one, if any). */
export const remindersSent = (o: Pick<OrderRecord, "paymentReminders" | "paymentReminderAt">) => o.paymentReminders ?? (o.paymentReminderAt ? 1 : 0);

/** Which reminder (1, 2 or 3) is due now, or null. `later`: other orders with the same e-mail placed after this one. */
export function reminderDue(order: Pick<OrderRecord, "paymentStatus" | "fulfillmentStatus" | "createdByAdmin" | "paymentReminderAt" | "paymentReminders" | "createdAt" | "email" | "accessTokenEnc">,
  later: Array<Pick<OrderRecord, "paymentStatus">>, now: Date): 1 | 2 | 3 | null {
  if (order.paymentStatus !== "pending" || order.fulfillmentStatus === "cancelled" || order.createdByAdmin || !order.accessTokenEnc) return null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(order.email) || /@example\.(com|org|net)$/i.test(order.email)) return null;
  const sent = remindersSent(order);
  if (sent >= REMINDER_AFTER_MS.length) return null;
  const age = now.getTime() - new Date(order.createdAt).getTime();
  if (age < REMINDER_AFTER_MS[sent] || age >= EXPIRE_AFTER_MS) return null;
  if (order.paymentReminderAt && now.getTime() - new Date(order.paymentReminderAt).getTime() < MIN_GAP_MS) return null;
  // Paid or ordered again since: the newest order is the one to remind about (or none).
  if (later.length) return null;
  return (sent + 1) as 1 | 2 | 3;
}

/** Whether a reminder is due now (any of the three). */
export const needsReminder = (...args: Parameters<typeof reminderDue>) => reminderDue(...args) !== null;

export async function sendPaymentReminders(now = new Date()): Promise<{ sent: number; skipped: number }> {
  if (isQuietHour(now)) return { sent: 0, skipped: 0 };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { sent: 0, skipped: 0 };
  const { data, error } = await supabase.from("orders")
    .select("id,email,created_at")
    .eq("payment_status", "pending")
    .eq("fulfillment_status", "awaiting_payment")
    .gte("created_at", new Date(now.getTime() - EXPIRE_AFTER_MS).toISOString())
    .lte("created_at", new Date(now.getTime() - REMINDER_AFTER_MS[0]).toISOString())
    .limit(50);
  if (error) throw new Error(`Nie udało się pobrać nieopłaconych zamówień: ${error.message}`);

  let sent = 0;
  let skipped = 0;
  for (const row of (data ?? []) as Array<{ id: string; email: string; created_at: string }>) {
    const order = await orderStore.findByIdAsync(row.id);
    if (!order) continue;
    const { data: laterRows } = await supabase.from("orders")
      .select("payment_status")
      .ilike("email", row.email.trim())
      .gt("created_at", row.created_at)
      .neq("id", row.id);
    const later = ((laterRows ?? []) as Array<{ payment_status: OrderRecord["paymentStatus"] }>).map((r) => ({ paymentStatus: r.payment_status }));
    const stage = reminderDue(order, later, now);
    if (!stage) { skipped++; continue; }

    // Marked first: a failed send is not retried, so nobody gets the same reminder twice.
    order.paymentReminderAt = now.toISOString();
    order.paymentReminders = stage;
    order.updatedAt = now.toISOString();
    await orderStore.saveAsync(order);
    const token = decryptSecret(order.accessTokenEnc!);
    const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
    const result = await sendPaymentReminderEmail({
      to: order.email,
      forWhom: order.nameForms ? `dla ${order.nameForms.genitive}` : `dla: ${order.recipientName}`,
      resumeUrl: `${site}/api/checkout/resume?t=${encodeURIComponent(token)}`,
      // The song made before payment: its first 30 s on the order page.
      listenUrl: order.assets?.audioPreview ? `${site}/zamowienie/${encodeURIComponent(token)}#odsluch` : undefined,
      // A/B test: half the customers hear about the song's second version here (lib/song-versions).
      altListenUrl: order.assets?.audioPreview && order.assets.audioPreviewAlt && order.songPreview?.versions && offersSecondVersion(order.id)
        ? `${site}/zamowienie/${encodeURIComponent(token)}?wersja=2#odsluch` : undefined,
      priceLabel: formatPricePln(order.amountGrosze),
      stage,
    });
    if (result.sent) sent++;
    else console.error("[reminder] not sent:", order.id, result.error);
  }
  return { sent, skipped };
}

/**
 * Unpaid orders 48 hours after they were placed: switched off (the order page says so, the
 * payment link no longer opens) and the song's clip deleted. The order stays in the admin
 * panel for the statistics. A payment that still comes in later (a slow transfer) is honoured:
 * the film is then made from scratch.
 */
export async function expireUnpaidOrders(now = new Date()): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data, error } = await supabase.from("orders").select("id")
    .eq("payment_status", "pending")
    .eq("fulfillment_status", "awaiting_payment")
    .lte("created_at", new Date(now.getTime() - EXPIRE_AFTER_MS).toISOString())
    .limit(50);
  if (error) throw new Error(`Nie udało się pobrać starych nieopłaconych zamówień: ${error.message}`);
  let expired = 0;
  for (const row of (data ?? []) as Array<{ id: string }>) {
    const order = await orderStore.findByIdAsync(row.id);
    if (!order || order.paymentStatus !== "pending" || order.createdByAdmin) continue;
    // The clips, and the customer's photos with the card made from them.
    const clips = [order.assets?.audioPreview, order.assets?.audioPreviewAlt, order.assets?.photoCard, order.photo?.recipient, order.photo?.self]
      .filter((c): c is string => Boolean(c));
    if (!(await orderStore.expireUnpaidAsync(order))) continue;
    if (clips.length) await deleteFromStorage(clips).catch((e: unknown) => console.error("[expire] files not deleted:", order.id, e));
    expired++;
  }
  return expired;
}
