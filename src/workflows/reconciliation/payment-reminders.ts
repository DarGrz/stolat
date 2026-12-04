import { APP_CONFIG, formatPricePln } from "@/lib/config";
import { orderStore } from "@/lib/orders-store";
import { decryptSecret } from "@/lib/security/crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendPaymentReminderEmail } from "@/services/email/email-service";
import type { OrderRecord } from "@/types/order";

/**
 * One e-mail to customers who filled the form but did not finish paying: an hour after the
 * order, never at night (22:00–8:00 Warsaw time, sent in the morning instead) and only within
 * 24 hours. Skipped when the same e-mail has since paid or placed a newer order.
 */
export const REMIND_AFTER_MS = 60 * 60 * 1000;
export const REMIND_WITHIN_MS = 24 * 60 * 60 * 1000;

export function isQuietHour(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 22 || hour < 8;
}

/** `later`: other orders with the same e-mail placed after this one. */
export function needsReminder(order: Pick<OrderRecord, "paymentStatus" | "createdByAdmin" | "paymentReminderAt" | "createdAt" | "email" | "accessTokenEnc">,
  later: Array<Pick<OrderRecord, "paymentStatus">>, now: Date): boolean {
  if (order.paymentStatus !== "pending" || order.createdByAdmin || order.paymentReminderAt || !order.accessTokenEnc) return false;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(order.email) || /@example\.(com|org|net)$/i.test(order.email)) return false;
  const age = now.getTime() - new Date(order.createdAt).getTime();
  if (age < REMIND_AFTER_MS || age > REMIND_WITHIN_MS) return false;
  // Paid or ordered again since: the newest order is the one to remind about (or none).
  return later.length === 0;
}

export async function sendPaymentReminders(now = new Date()): Promise<{ sent: number; skipped: number }> {
  if (isQuietHour(now)) return { sent: 0, skipped: 0 };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { sent: 0, skipped: 0 };
  const { data, error } = await supabase.from("orders")
    .select("id,email,created_at")
    .eq("payment_status", "pending")
    .gte("created_at", new Date(now.getTime() - REMIND_WITHIN_MS).toISOString())
    .lte("created_at", new Date(now.getTime() - REMIND_AFTER_MS).toISOString())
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
    if (!needsReminder(order, later, now)) { skipped++; continue; }

    // Marked first: a failed send is not retried, so nobody gets two reminders.
    order.paymentReminderAt = now.toISOString();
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
      priceLabel: formatPricePln(order.amountGrosze),
    });
    if (result.sent) sent++;
    else console.error("[reminder] not sent:", order.id, result.error);
  }
  return { sent, skipped };
}
