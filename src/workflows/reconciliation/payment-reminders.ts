import { APP_CONFIG, formatPricePln } from "@/lib/config";
import { offersSecondVersion } from "@/lib/song-versions";
import { orderStore } from "@/lib/orders-store";
import { decryptSecret } from "@/lib/security/crypto";
import { deleteFromStorage } from "@/lib/storage";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendPaymentReminderEmail } from "@/services/email/email-service";
import type { OrderRecord } from "@/types/order";

/**
 * Up to three e-mails to customers who filled the form but did not pay: 30 minutes after the order
 * (with the first 30 s of the song when ready), the next day at 10:00 and the next day at 20:30
 * ("last chance"; Warsaw time), all before the order is switched off 48 hours after it was placed
 * (expireUnpaidOrders). Never at night (22:00–8:00 Warsaw time: sent in the morning instead), at
 * least 6 hours apart; when the first one went out the morning of the next day (a night order), the
 * 10:00 one is skipped, so nobody gets three in one day. Skipped when the same e-mail has since paid
 * or placed a newer order.
 */
export const FIRST_REMINDER_MS = 30 * 60 * 1000;
export const EXPIRE_AFTER_MS = 48 * 60 * 60 * 1000;
const MIN_GAP_MS = 6 * 60 * 60 * 1000;
const ZONE = "Europe/Warsaw";

export function isQuietHour(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 22 || hour < 8;
}

/** The calendar day in Warsaw, e.g. "2026-12-10". */
const warsawDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** The moment a Warsaw wall-clock time happens, `days` after the Warsaw day of `from`. */
export function warsawTime(from: Date, days: number, hour: number, minute: number): Date {
  const [y, m, d] = warsawDay(from).split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d + days, hour, minute);
  // Warsaw is UTC+1 or +2: the offset at that moment, read back from the clock.
  const shown = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "numeric", minute: "numeric", hourCycle: "h23" }).format(new Date(guess));
  const [sh, sm] = shown.split(":").map(Number);
  let offset = (sh * 60 + sm - (hour * 60 + minute)) * 60 * 1000;
  if (offset < -12 * 3600e3) offset += 24 * 3600e3;
  return new Date(guess - offset);
}

/** When each reminder is due for an order placed at `created`. */
export function reminderTimes(created: Date): [Date, Date, Date] {
  return [new Date(created.getTime() + FIRST_REMINDER_MS), warsawTime(created, 1, 10, 0), warsawTime(created, 1, 20, 30)];
}

/** When the order is switched off, in words for the last reminder: "dziś o 21:30" or "jutro o 9:15". */
export function expiryLabel(createdAt: string, now: Date): { day: "dziś" | "jutro"; time: string } {
  const at = new Date(new Date(createdAt).getTime() + EXPIRE_AFTER_MS);
  const time = new Intl.DateTimeFormat("pl-PL", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(at);
  return { day: warsawDay(at) === warsawDay(now) ? "dziś" : "jutro", time };
}

/** Reminders already sent (orders from before the count: one, if any). */
export const remindersSent = (o: Pick<OrderRecord, "paymentReminders" | "paymentReminderAt">) => o.paymentReminders ?? (o.paymentReminderAt ? 1 : 0);

/** Which reminder (1, 2 or 3) is due now, or null. `later`: other orders with the same e-mail placed after this one. */
export function reminderDue(order: Pick<OrderRecord, "paymentStatus" | "fulfillmentStatus" | "createdByAdmin" | "paymentReminderAt" | "paymentReminders" | "createdAt" | "email" | "accessTokenEnc">,
  later: Array<Pick<OrderRecord, "paymentStatus">>, now: Date): 1 | 2 | 3 | null {
  if (order.paymentStatus !== "pending" || order.fulfillmentStatus === "cancelled" || order.createdByAdmin || !order.accessTokenEnc) return null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(order.email) || /@example\.(com|org|net)$/i.test(order.email)) return null;
  const created = new Date(order.createdAt);
  if (now.getTime() - created.getTime() >= EXPIRE_AFTER_MS) return null;
  const times = reminderTimes(created);
  let sent = remindersSent(order);
  // A night order: the first reminder went out the next morning, so the 10:00 one is left out.
  if (sent === 1 && order.paymentReminderAt && warsawDay(new Date(order.paymentReminderAt)) === warsawDay(times[1])) sent = 2;
  if (sent >= times.length) return null;
  if (now < times[sent]) return null;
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
    .lte("created_at", new Date(now.getTime() - FIRST_REMINDER_MS).toISOString())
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
      // A/B test: half the customers hear about the song's second version (lib/song-versions), never in
      // the first, gentle reminder: only from the second one on.
      altListenUrl: stage >= 2 && order.assets?.audioPreview && order.assets.audioPreviewAlt && order.songPreview?.versions && offersSecondVersion(order.id)
        ? `${site}/zamowienie/${encodeURIComponent(token)}?wersja=2#odsluch` : undefined,
      priceLabel: formatPricePln(order.amountGrosze),
      stage,
      expires: stage === 3 ? expiryLabel(order.createdAt, now) : undefined,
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
    const clips = [order.assets?.audioPreview, order.assets?.audioPreviewAlt, order.assets?.photoCard, order.assets?.previewCard, order.photo?.recipient, order.photo?.self]
      .filter((c): c is string => Boolean(c));
    if (!(await orderStore.expireUnpaidAsync(order))) continue;
    if (clips.length) await deleteFromStorage(clips).catch((e: unknown) => console.error("[expire] files not deleted:", order.id, e));
    expired++;
  }
  return expired;
}
