import { genderOf, genderOfName, lookupName } from "@/lib/names";
import { after, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createOrderSchema } from "@/lib/validation/order";
import { findProfanity } from "@/lib/moderation/profanity";
import { APP_CONFIG, orderPriceGrosze } from "@/lib/config";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import { encryptSecret } from "@/lib/security/crypto";
import { orderStore } from "@/lib/orders-store";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { metaClickId, parseEntry } from "@/lib/attribution";
import { markFormSent } from "@/lib/form-progress";
import { createPaymentSession, pendingCookieOptions } from "@/lib/payment-session";
import { pickSurpriseGift } from "@/lib/surprise-gifts";
import { performanceForMotif } from "@/lib/motif-performance";
import { getOfferedConcertMode } from "@/lib/concert-option";
import { emailDomainAcceptsMail } from "@/lib/email/domain-check";
import { suggestEmail } from "@/lib/email/typos";
import { deleteUploads, takeFace } from "@/lib/photo-card";
import { campaignCountry, requestCountry, utmTags } from "@/lib/market/country";
import { recordOrderOrigin } from "@/lib/market/store";
import type { OrderPhoto } from "@/types/order";

function cookie(request: Request, name: string): string | undefined {
  const match = request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]!).trim() || undefined : undefined;
}

export async function POST(request: Request) {
  const limit = rateLimit(`checkout:${getClientIp(request)}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Zbyt wiele prób. Spróbuj ponownie za kilka minut." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || "Nieprawidłowe dane formularza." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    // Vulgar words never go into a song (or onto our channels): ask the customer to fix them.
    const fields: Array<[string, string | undefined]> = [
      ["Imię", input.recipientName], ["Od kogo", input.senderName],
      ["Okazja", input.customOccasion], ["Szczegóły", input.hobbies], ["Motyw", input.motifText],
    ];
    for (const [label, value] of fields) {
      const words = findProfanity(value);
      if (words.length) {
        return NextResponse.json(
          { error: `Pole „${label}” zawiera słowa, których nie możemy użyć w piosence (${words.join(", ")}). Popraw je, aby kontynuować.` },
          { status: 400 }
        );
      }
    }
    // A domain that takes no mail ("jan@gmajl.pl"): the film would never reach the customer.
    if (!(await emailDomainAcceptsMail(input.email))) {
      const suggestion = suggestEmail(input.email);
      return NextResponse.json(
        { error: suggestion
          ? `Adres e-mail ${input.email} nie istnieje. Czy chodziło Ci o ${suggestion}?`
          : `Domena adresu ${input.email} nie przyjmuje poczty. Sprawdź, czy adres e-mail jest poprawny.`,
          field: "email", suggestion },
        { status: 400 }
      );
    }
    // "Koncert Życzeń" paused from the panel (too many songs waiting) or the live stream is off.
    if (input.concert && !input.photo && (await getOfferedConcertMode().catch(() => "hidden")) !== "open") {
      return NextResponse.json({ error: "Koncert Życzeń chwilowo nie przyjmuje zgłoszeń (transmisja jest wyłączona) — odśwież stronę i zamów piosenkę bez tej opcji." }, { status: 409 });
    }
    // The customer clicks who the song is for; the names table gives the right forms of the name.
    const known = lookupName(input.recipientName, input.recipientType ? genderOf(input.recipientType) : genderOfName(input.recipientName));
    const orderId = randomUUID();
    // "Karta ze zdjęcia": the chosen faces are cut out and kept with the order (uploads deleted).
    let photo: OrderPhoto | undefined;
    if (input.photo) {
      try {
        const [recipient, self] = await Promise.all([
          takeFace(input.photo.recipient.id, input.photo.recipient.face, `video/${orderId}/photo-recipient.jpg`),
          input.photo.companion === "self" && input.photo.self
            ? takeFace(input.photo.self.id, input.photo.self.face, `video/${orderId}/photo-self.jpg`) : Promise.resolve(undefined),
        ]);
        photo = { recipient, self, companion: input.photo.companion, consentAt: new Date().toISOString() };
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Nie udało się użyć zdjęcia.", field: "photo" }, { status: 400 });
      }
      void deleteUploads([input.photo.recipient.id, ...(input.photo.self ? [input.photo.self.id] : [])]);
    }
    // A film with a photo is never published (only the customer gets it), so no concert either.
    const publish = input.allowPublicDistribution && !photo;
    const rawToken = generateOrderToken();
    const tokenHash = hashToken(rawToken);
    const now = new Date().toISOString();

    const order = await orderStore.saveAsync({
      id: orderId,
      tokenHash,
      occasionType: input.occasionType,
      recipientType: input.recipientType,
      customOccasion: input.customOccasion,
      recipientName: known?.nominative ?? input.recipientName,
      nameForms: known ? { genitive: known.genitive, vocative: known.vocative } : undefined,
      // "Niespodzianka": the gift is drawn here, so the order always keeps the same one.
      motif: input.motif ? { kind: input.motif, text: input.motif === "wlasny" ? input.motifText : input.motif === "niespodzianka" ? pickSurpriseGift(orderId).label : undefined } : undefined,
      // The singers the customer chose are shown on the card and sing the song.
      performance: performanceForMotif(input.motif, input.recipientType),
      senderName: input.senderName,
      age: input.age ?? null,
      hobbies: input.hobbies,
      musicStyle: input.musicStyle,
      mood: input.mood,
      email: input.email,
      wantsInvoice: input.wantsInvoice,
      invoiceType: input.invoiceType,
      companyName: input.companyName,
      nip: input.nip || undefined,
      amountGrosze: orderPriceGrosze(input.motif, input.concert && publish, Boolean(photo)),
      concert: (input.concert && publish) || undefined,
      // The card looks like the form's preview (a light photo with our lettering).
      cardLook: "form",
      photo,
      currency: APP_CONFIG.currency,
      paymentStatus: "pending",
      fulfillmentStatus: "awaiting_payment",
      invoiceStatus: "pending",
      allowPublicDistribution: publish,
      termsVersion: APP_CONFIG.termsVersion,
      facebookConsentVersion: publish ? input.facebookConsentVersion : undefined,
      marketingEmailsAt: input.marketingEmails ? now : undefined,
      accessTokenEnc: encryptSecret(rawToken),
      // Shown only in the admin panel: to see where buyers come from and spot repeat buyers.
      visitor: {
        ip: getClientIp(request) === "unknown" ? undefined : getClientIp(request).slice(0, 64),
        userAgent: request.headers.get("user-agent")?.slice(0, 300) || undefined,
        ...parseEntry(input.entry, new URL(APP_CONFIG.siteUrl).hostname),
        // The UTM tags as they were (e.g. utm_campaign=stolatci_de_pl), for the market reports.
        utm: utmTags(input.entry?.search),
        // Only with marketing consent: what Meta needs to match the purchase to the ad.
        ...(input.marketing ? {
          marketing: true,
          fbc: metaClickId(cookie(request, "_fbc"), input.entry?.search),
          fbp: cookie(request, "_fbp")?.match(/^fb\.\d\.\d+\.\d+$/)?.[0],
        } : {}),
      },
      createdAt: now,
      updatedAt: now,
    });
    await markFormSent(input.formId, order.id);
    // Country of the IP (Vercel) and of the campaign, in the order's own columns (best effort).
    const origin = { ipCountry: requestCountry(request), campaignCountry: campaignCountry(input.entry?.search) };
    after(() => recordOrderOrigin(order.id, origin));

    // First the order page ("Nagrywamy piosenkę…" with the payment button and, a minute or
    // two later, the first 30 s of the song); the payment opens from there (/api/checkout/resume).
    // Coming back from the payment with the browser's back button lands there too, not on the
    // home page. CHECKOUT_DIRECT_PAYMENT=true goes straight to the payment as before.
    if (process.env.CHECKOUT_DIRECT_PAYMENT !== "true" && process.env.SONG_PREVIEW !== "false") {
      return NextResponse.json({ orderId: order.id, checkoutUrl: `/zamowienie/${encodeURIComponent(rawToken)}`, mode: "order_page" });
    }

    // PAYMENT_PROVIDER=payu sends every customer to PayU's page (BLIK, cards, transfers);
    // otherwise Stripe. One button for the customer either way.
    const payment = await createPaymentSession(order, rawToken, getClientIp(request));
    const response = NextResponse.json({ orderId: order.id, checkoutUrl: payment.checkoutUrl, mode: payment.mode });
    if (payment.cookie) response.cookies.set(payment.cookie.name, payment.cookie.value, pendingCookieOptions(payment.cookie.maxAge));
    return response;
  } catch (err) {
    console.error("[checkout] POST error:", err);
    return NextResponse.json(
      { error: "Nie udało się utworzyć zamówienia." },
      { status: 500 }
    );
  }
}
