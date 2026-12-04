import { randomUUID } from "crypto";
import { APP_CONFIG, FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { genderOf, lookupName } from "@/lib/names";
import { orderStore } from "@/lib/orders-store";
import { encryptSecret } from "@/lib/security/crypto";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import type { AdminOrderInput } from "@/lib/validation/admin-order";
import { performanceForMotif } from "@/lib/motif-performance";
import { pickSurpriseGift } from "@/lib/surprise-gifts";
import type { OrderRecord } from "@/types/order";
import { RECIPIENT_PROFILES, resolveRecipientType, selectPerformance } from "@/workflows/production/profiles";

/**
 * Saves a film made without payment (the admin panel and the film series). It is queued
 * like a paid order: the production runner picks it up (the panel also starts it at once).
 */
export async function createAdminFilm(input: AdminOrderInput, email: string): Promise<{ order: OrderRecord; rawToken: string }> {
  const rawToken = generateOrderToken();
  const now = new Date().toISOString();
  const recipientType = resolveRecipientType(input.recipientType, input.recipientName);
  const id = randomUUID();
  const known = lookupName(input.recipientName, genderOf(recipientType));
  // The lead singer is always the opposite sex of the recipient (a duet is a man and a woman).
  const lead = RECIPIENT_PROFILES[recipientType].vocal;
  // The customer's form (a gift or singers chosen) decides like at checkout.
  const performance = input.motif ? performanceForMotif(input.motif, input.recipientType)
    : input.performers === "none" ? undefined
    : input.performers === "random" ? selectPerformance(id, lead)
    : { kind: input.performers, lead };

  const order = await orderStore.saveAsync({
    id,
    tokenHash: hashToken(rawToken),
    occasionType: input.occasionType,
    customOccasion: input.occasionType === "custom" ? input.customOccasion : undefined,
    recipientType,
    recipientName: known?.nominative ?? input.recipientName,
    nameForms: known ? { genitive: known.genitive, vocative: known.vocative } : undefined,
    senderName: input.senderName,
    age: input.age ?? null,
    hobbies: input.hobbies,
    musicStyle: input.musicStyle,
    motif: input.motif ? { kind: input.motif, text: input.motif === "niespodzianka" ? pickSurpriseGift(id).label : undefined } : undefined,
    mood: input.mood,
    email: input.email || email,
    wantsInvoice: false,
    // The database requires a positive amount; `createdByAdmin` marks it as not paid for.
    amountGrosze: APP_CONFIG.priceGrosze,
    currency: APP_CONFIG.currency,
    paymentStatus: "paid",
    fulfillmentStatus: "queued",
    productionState: "paid",
    invoiceStatus: "pending",
    // The subscribe button only makes sense on YouTube, so it publishes the film there.
    allowPublicDistribution: input.publish || input.subscribeButton,
    // A film with the YouTube subscribe button goes to YouTube only, never to Facebook
    // (Facebook publishing requires this consent version).
    facebookConsentVersion: input.publish && !input.subscribeButton ? FACEBOOK_CONSENT_VERSION : undefined,
    subscribeButton: input.subscribeButton || undefined,
    termsVersion: APP_CONFIG.termsVersion,
    accessTokenEnc: encryptSecret(rawToken),
    createdByAdmin: true,
    customPrompts: Object.values(input.prompts).some(Boolean) ? input.prompts : undefined,
    performance,
    createdAt: now,
    updatedAt: now,
  });
  return { order, rawToken };
}
