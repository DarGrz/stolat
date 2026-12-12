/**
 * A wrong e-mail after the order: the customer corrects it on the order page, or an admin in the
 * panel. A delivered song is sent again to the new address at once; otherwise the production and
 * the payment reminders use the new address (they read it fresh).
 */
import { z } from "zod";
import type { OrderRecord } from "@/types/order";
import { orderStore } from "@/lib/orders-store";
import { emailDomainAcceptsMail } from "@/lib/email/domain-check";
import { suggestEmail } from "@/lib/email/typos";

/** How many times the customer may change the address on the order page. */
export const CUSTOMER_EMAIL_CHANGES = 3;

const emailSchema = z.string().trim().email().max(160);

export async function checkNewEmail(raw: unknown): Promise<{ ok: true; email: string } | { ok: false; error: string; suggestion?: string }> {
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Podaj poprawny adres e-mail." };
  const email = parsed.data;
  if (!(await emailDomainAcceptsMail(email))) {
    const suggestion = suggestEmail(email) ?? undefined;
    return { ok: false, error: suggestion ? `Adres ${email} nie istnieje. Czy chodziło Ci o ${suggestion}?` : `Domena adresu ${email} nie przyjmuje poczty. Sprawdź adres.`, suggestion };
  }
  return { ok: true, email };
}

/** The song was already e-mailed: send it again (to the new address). */
export function songDelivered(order: OrderRecord): boolean {
  return order.paymentStatus === "paid" && Boolean(order.emailSentAt);
}

export async function changeOrderEmail(order: OrderRecord, to: string, by: string): Promise<{ order: OrderRecord; resent: boolean; resendError?: string }> {
  const updated = await orderStore.changeEmailAsync(order, to, by);
  if (!songDelivered(updated)) return { order: updated, resent: false };
  // Loaded only here: the production module is heavy.
  const { sendReadyEmailForOrder } = await import("@/workflows/production/pipeline");
  try {
    await sendReadyEmailForOrder(updated);
    return { order: updated, resent: true };
  } catch (err) {
    return { order: updated, resent: false, resendError: err instanceof Error ? err.message : String(err) };
  }
}

/** The customer has used up the changes on the order page (then: write to us). */
export function customerChangesLeft(order: OrderRecord): number {
  return Math.max(0, CUSTOMER_EMAIL_CHANGES - (order.emailChanges ?? []).filter((c) => c.by === "klient").length);
}
