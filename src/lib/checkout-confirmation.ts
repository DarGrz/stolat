import { createHash } from "crypto";
import { z } from "zod";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";

export const CHECKOUT_CONFIRMATION_MAX_AGE = 60 * 60;
export const CHECKOUT_PENDING_MAX_AGE = 24 * 60 * 60;

const confirmationSchema = z.object({
  orderId: z.uuid(),
  orderToken: z.string().min(1).max(256),
  amountGrosze: z.number().int().positive(),
  currency: z.literal("PLN"),
  expiresAt: z.number().int(),
});

export type CheckoutConfirmation = z.infer<typeof confirmationSchema>;

export function encodeCheckoutConfirmation(confirmation: CheckoutConfirmation): string {
  return encryptSecret(JSON.stringify(confirmationSchema.parse(confirmation)));
}

export function decodeCheckoutConfirmation(value: string): CheckoutConfirmation {
  const parsed: unknown = JSON.parse(decryptSecret(value));
  const confirmation = confirmationSchema.parse(parsed);
  if (confirmation.expiresAt <= Date.now()) throw new Error("Potwierdzenie płatności wygasło.");
  return confirmation;
}

export function purchaseEventId(orderId: string): string {
  return createHash("sha256").update(`stolatci-purchase:${orderId}`).digest("hex");
}

export function pendingCookieName(sessionId: string): string {
  return `slc_pending_${createHash("sha256").update(sessionId).digest("hex")}`;
}

export function confirmationCookieName(eventId: string): string {
  if (!/^[a-f0-9]{64}$/.test(eventId)) throw new Error("Nieprawidłowy identyfikator potwierdzenia.");
  return `slc_confirmation_${eventId}`;
}

export function decodeEventConfirmation(value: string, eventId: string): CheckoutConfirmation {
  confirmationCookieName(eventId);
  const confirmation = decodeCheckoutConfirmation(value);
  if (purchaseEventId(confirmation.orderId) !== eventId) throw new Error("Potwierdzenie nie pasuje do zamówienia.");
  return confirmation;
}
