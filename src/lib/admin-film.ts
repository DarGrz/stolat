import { randomUUID } from "crypto";
import { APP_CONFIG, FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { genderOf, lookupName } from "@/lib/names";
import { orderStore } from "@/lib/orders-store";
import { deleteUploads, takeFace } from "@/lib/photo-card";
import { encryptSecret } from "@/lib/security/crypto";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import type { AdminOrderInput, AdminSongInput } from "@/lib/validation/admin-order";
import { ENSEMBLES } from "@/lib/ensembles";
import { performanceForMotif } from "@/lib/motif-performance";
import { pickSurpriseGift } from "@/lib/surprise-gifts";
import { SONG_BAND, type Ensemble, type OrderPhoto, type OrderRecord, type Performance } from "@/types/order";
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
  // "Teledysk z Twoich zdjęć": the faces are cropped into the order's folder (the uploads go).
  const photoInput = input.audioOnly ? undefined : input.photo;
  let photo: OrderPhoto | undefined;
  if (photoInput) {
    const [recipient, self] = await Promise.all([
      takeFace(photoInput.recipient.id, photoInput.recipient.face, `video/${id}/photo-recipient.jpg`),
      photoInput.companion === "self" && photoInput.self
        ? takeFace(photoInput.self.id, photoInput.self.face, `video/${id}/photo-self.jpg`) : Promise.resolve(undefined),
    ]);
    photo = { recipient, self, companion: photoInput.companion, consentAt: now };
    void deleteUploads([photoInput.recipient.id, ...(photoInput.self ? [photoInput.self.id] : [])]);
  }
  // The admin decides (the form leaves it off with a photo: only with the people's consent).
  const publish = input.publish || input.subscribeButton;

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
    allowPublicDistribution: !input.audioOnly && publish,
    // A film with the YouTube subscribe button goes to YouTube only, never to Facebook
    // (Facebook publishing requires this consent version).
    facebookConsentVersion: publish && input.publish && !input.subscribeButton && !input.audioOnly ? FACEBOOK_CONSENT_VERSION : undefined,
    subscribeButton: (publish && input.subscribeButton && !input.audioOnly) || undefined,
    audioOnly: input.audioOnly || undefined,
    termsVersion: APP_CONFIG.termsVersion,
    accessTokenEnc: encryptSecret(rawToken),
    createdByAdmin: true,
    customPrompts: Object.values(input.prompts).some(Boolean) ? input.prompts : undefined,
    performance,
    photo,
    createdAt: now,
    updatedAt: now,
  });
  return { order, rawToken };
}

/** The performers on a free song's card: the lead follows the chosen voice. */
function songPerformance(input: AdminSongInput): Performance | undefined {
  const lead = input.voice === "male" ? "male" : "female";
  if (input.performers === "none") return undefined;
  if (input.performers === "solo") return { kind: "solo", lead };
  if (input.performers === "duet") return { kind: "duet", lead };
  if (input.performers === "orchestra") return { kind: "orchestra", lead };
  const ensemble = input.performers as Ensemble;
  return { kind: ENSEMBLES[ensemble].kind, lead: ENSEMBLES[ensemble].lead ?? lead, ensemble };
}

/**
 * A song without wishes (admin panel only). Production stops after the lyrics and the music
 * until the admin approves them; the film goes to YouTube (film and Short), not to Facebook
 * and not by e-mail.
 */
export async function createAdminSong(input: AdminSongInput, email: string): Promise<{ order: OrderRecord; rawToken: string }> {
  const rawToken = generateOrderToken();
  const now = new Date().toISOString();
  const order = await orderStore.saveAsync({
    id: randomUUID(),
    tokenHash: hashToken(rawToken),
    occasionType: "custom",
    // Shown in the admin list and used where a name is required; never sung or printed.
    recipientName: SONG_BAND,
    musicStyle: "auto",
    mood: input.mood,
    email,
    wantsInvoice: false,
    amountGrosze: APP_CONFIG.priceGrosze,
    currency: APP_CONFIG.currency,
    paymentStatus: "paid",
    fulfillmentStatus: "queued",
    productionState: "paid",
    invoiceStatus: "pending",
    allowPublicDistribution: input.publish,
    termsVersion: APP_CONFIG.termsVersion,
    accessTokenEnc: encryptSecret(rawToken),
    createdByAdmin: true,
    customPrompts: input.prompts,
    performance: songPerformance(input),
    freeSong: { title: input.title, theme: input.theme, voice: input.voice },
    createdAt: now,
    updatedAt: now,
  });
  return { order, rawToken };
}

/**
 * A "song of the day" (Piosenki dnia): a free song made without the admin's approval, published
 * everywhere (YouTube, Facebook, Instagram, TikTok) at its time — our own content, so the latest
 * publishing consent version is set. Never e-mailed.
 */
export async function createDailySong(input: {
  title: string;
  theme: string;
  voice: "female" | "male";
  musicStyle: string;
  daily: NonNullable<NonNullable<OrderRecord["freeSong"]>["daily"]>;
}, email: string): Promise<OrderRecord> {
  const rawToken = generateOrderToken();
  const now = new Date().toISOString();
  return orderStore.saveAsync({
    id: randomUUID(),
    tokenHash: hashToken(rawToken),
    occasionType: "custom",
    recipientName: SONG_BAND,
    musicStyle: "auto",
    mood: "wesola",
    email,
    wantsInvoice: false,
    amountGrosze: APP_CONFIG.priceGrosze,
    currency: APP_CONFIG.currency,
    paymentStatus: "paid",
    fulfillmentStatus: "queued",
    productionState: "paid",
    invoiceStatus: "pending",
    allowPublicDistribution: true,
    facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
    termsVersion: APP_CONFIG.termsVersion,
    accessTokenEnc: encryptSecret(rawToken),
    createdByAdmin: true,
    customPrompts: { music: input.musicStyle },
    freeSong: { title: input.title, theme: input.theme, voice: input.voice, approvedAt: now, daily: input.daily },
    createdAt: now,
    updatedAt: now,
  });
}
