import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createOrderSchema } from "@/lib/validation/order";
import { APP_CONFIG } from "@/lib/config";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import { orderStore } from "@/lib/orders-store";

export async function POST(request: Request) {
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
    const rawToken = generateOrderToken();
    const tokenHash = hashToken(rawToken);
    const now = new Date().toISOString();

    const order = await orderStore.saveAsync({
      id: randomUUID(),
      tokenHash,
      occasionType: input.occasionType,
      customOccasion: input.customOccasion,
      recipientName: input.recipientName,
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
      createdAt: now,
      updatedAt: now,
    });

    // In production with STRIPE_SECRET_KEY configured, create a Stripe Checkout Session here.
    // Never start paid generation before verified Stripe webhook confirmation.
    return NextResponse.json({
      orderId: order.id,
      checkoutUrl: `/zamowienie/${rawToken}`,
      mode: process.env.STRIPE_SECRET_KEY ? "stripe_configured" : "sandbox_preview",
    });
  } catch {
    return NextResponse.json(
      { error: "Nie udało się utworzyć zamówienia." },
      { status: 500 }
    );
  }
}
