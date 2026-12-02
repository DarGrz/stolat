import { genderOf, lookupName } from "@/lib/names";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import Stripe from "stripe";
import { createOrderSchema } from "@/lib/validation/order";
import { findProfanity } from "@/lib/moderation/profanity";
import { APP_CONFIG } from "@/lib/config";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import { encryptSecret } from "@/lib/security/crypto";
import { orderStore } from "@/lib/orders-store";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { CHECKOUT_PENDING_MAX_AGE, encodeCheckoutConfirmation, pendingCookieName } from "@/lib/checkout-confirmation";
import { parseEntry } from "@/lib/attribution";
import { createPayUOrder, payuConfig } from "@/services/payments/payu";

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
      ["Okazja", input.customOccasion], ["Szczegóły", input.hobbies],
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
    // The customer clicks who the song is for; the names table gives the right forms of the name.
    const known = input.recipientType ? lookupName(input.recipientName, genderOf(input.recipientType)) : null;
    const rawToken = generateOrderToken();
    const tokenHash = hashToken(rawToken);
    const now = new Date().toISOString();

    const order = await orderStore.saveAsync({
      id: randomUUID(),
      tokenHash,
      occasionType: input.occasionType,
      recipientType: input.recipientType,
      customOccasion: input.customOccasion,
      recipientName: known?.nominative ?? input.recipientName,
      nameForms: known ? { genitive: known.genitive, vocative: known.vocative } : undefined,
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
      amountGrosze: APP_CONFIG.priceGrosze,
      currency: APP_CONFIG.currency,
      paymentStatus: "pending",
      fulfillmentStatus: "awaiting_payment",
      invoiceStatus: "pending",
      allowPublicDistribution: input.allowPublicDistribution,
      termsVersion: APP_CONFIG.termsVersion,
      facebookConsentVersion: input.allowPublicDistribution ? input.facebookConsentVersion : undefined,
      accessTokenEnc: encryptSecret(rawToken),
      // Shown only in the admin panel: to see where buyers come from and spot repeat buyers.
      visitor: {
        ip: getClientIp(request) === "unknown" ? undefined : getClientIp(request).slice(0, 64),
        userAgent: request.headers.get("user-agent")?.slice(0, 300) || undefined,
        ...parseEntry(input.entry, new URL(APP_CONFIG.siteUrl).hostname),
      },
      createdAt: now,
      updatedAt: now,
    });

    // PAYMENT_PROVIDER=payu sends every customer to PayU's page (BLIK, cards, transfers);
    // otherwise Stripe. One button for the customer either way.
    const payu = process.env.PAYMENT_PROVIDER === "payu" ? payuConfig() : null;
    if (payu) {
      const site = APP_CONFIG.siteUrl.replace(/\/$/, "");
      const ip = getClientIp(request);
      const payment = await createPayUOrder(payu, {
        extOrderId: order.id,
        totalAmount: order.amountGrosze,
        description: `${APP_CONFIG.productName} dla: ${order.recipientName}`,
        productName: `${APP_CONFIG.productName} — ${order.recipientName}`,
        email: order.email,
        customerIp: ip === "unknown" ? "127.0.0.1" : ip,
        notifyUrl: `${site}/api/payments/payu/notify`,
        continueUrl: `${site}/api/payments/payu/return?o=${order.id}`,
      });
      order.jobIds = { ...order.jobIds, payu: payment.orderId };
      await orderStore.saveAsync(order);
      const response = NextResponse.json({ orderId: order.id, checkoutUrl: payment.redirectUri, mode: payu.sandbox ? "payu_sandbox" : "payu" });
      response.cookies.set(pendingCookieName(`payu:${order.id}`), encodeCheckoutConfirmation({
        orderId: order.id,
        orderToken: rawToken,
        amountGrosze: order.amountGrosze,
        currency: "PLN",
        expiresAt: Date.now() + CHECKOUT_PENDING_MAX_AGE * 1000,
      }), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: CHECKOUT_PENDING_MAX_AGE,
      });
      return response;
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
    const paymentsEnabled = process.env.PAYMENTS_ENABLED === "true";

    if (stripeSecret && paymentsEnabled) {
      const stripe = new Stripe(stripeSecret);
      const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
      const productId = process.env.NEXT_STRIPE_PRODUCT_PIOSENKA;
      const taxRateId = process.env.NEXT_STRIPE_TAX_RATE;

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        // Always Polish, whatever the customer's browser language.
        locale: "pl",
        customer_email: order.email,
        client_reference_id: order.id,
        line_items: [
          {
            price_data: {
              currency: "pln",
              unit_amount: order.amountGrosze,
              ...(productId
                ? { product: productId }
                : {
                    product_data: {
                      name: `${APP_CONFIG.productName} — ${order.recipientName}`,
                    },
                  }),
            },
            quantity: 1,
            ...(taxRateId ? { tax_rates: [taxRateId] } : {}),
          },
        ],
        metadata: {
          orderId: order.id,
          tokenHash,
          rawToken,
        },
        success_url: `${siteUrl}/zamowienie/${rawToken}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/#zamow?cancelled=1`,
      });

      const response = NextResponse.json({
        orderId: order.id,
        checkoutUrl: session.url || `/zamowienie/${rawToken}`,
        mode: "stripe_live_checkout",
      });
      response.cookies.set(pendingCookieName(session.id), encodeCheckoutConfirmation({
        orderId: order.id,
        orderToken: rawToken,
        amountGrosze: order.amountGrosze,
        currency: order.currency,
        expiresAt: Date.now() + CHECKOUT_PENDING_MAX_AGE * 1000,
      }), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: CHECKOUT_PENDING_MAX_AGE,
      });
      return response;
    }

    return NextResponse.json({
      orderId: order.id,
      checkoutUrl: `/zamowienie/${rawToken}`,
      mode: stripeSecret ? "stripe_configured_awaiting_enable" : "sandbox_preview",
    });
  } catch (err) {
    console.error("[checkout] POST error:", err);
    return NextResponse.json(
      { error: "Nie udało się utworzyć zamówienia." },
      { status: 500 }
    );
  }
}
