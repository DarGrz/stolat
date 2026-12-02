import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { APP_CONFIG, FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { genderOf, lookupName } from "@/lib/names";
import { orderStore } from "@/lib/orders-store";
import { encryptSecret } from "@/lib/security/crypto";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import { adminOrderSchema } from "@/lib/validation/admin-order";
import { startProduction } from "@/workflows/production/pipeline";
import { RECIPIENT_PROFILES, resolveRecipientType, selectPerformance } from "@/workflows/production/profiles";

export const runtime = "nodejs";
// Production starts inside this request (see startProduction).
export const maxDuration = 300;

/** Creates a film without payment and starts the automatic production right away. */
export async function POST(req: Request) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin?.email) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const parsed = adminOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Nieprawidłowe dane." }, { status: 400 });
  }
  const input = parsed.data;
  const rawToken = generateOrderToken();
  const now = new Date().toISOString();
  const recipientType = resolveRecipientType(input.recipientType, input.recipientName);
  const id = randomUUID();
  const known = lookupName(input.recipientName, genderOf(recipientType));
  // The lead singer is always the opposite sex of the recipient (a duet is a man and a woman).
  const lead = RECIPIENT_PROFILES[recipientType].vocal;
  const performance = input.performers === "none" ? undefined
    : input.performers === "random" ? selectPerformance(id, lead)
    : { kind: input.performers, lead };

  try {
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
      musicStyle: "auto",
      mood: input.mood,
      email: input.email || admin.email,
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

    startProduction(order.id);
    console.info("[admin] film created without payment:", order.id, "by", admin.id);
    return NextResponse.json({ order, orderUrl: `/zamowienie/${rawToken}` }, { status: 201 });
  } catch (error) {
    console.error("[admin] creating film failed:", error);
    return NextResponse.json({ error: "Nie udało się utworzyć zamówienia." }, { status: 500 });
  }
}
