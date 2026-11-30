import { NextRequest, NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { confirmationCookieName, decodeEventConfirmation } from "@/lib/checkout-confirmation";

export async function GET(request: NextRequest) {
  try {
    const eventId = request.nextUrl.searchParams.get("e") ?? "";
    const cookieName = confirmationCookieName(eventId);
    const value = request.cookies.get(cookieName)?.value;
    if (!value) return NextResponse.redirect(APP_CONFIG.siteUrl, 303);
    const confirmation = decodeEventConfirmation(value, eventId);
    const response = NextResponse.redirect(`${APP_CONFIG.siteUrl}/zamowienie/${encodeURIComponent(confirmation.orderToken)}`, 303);
    response.cookies.delete(cookieName);
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[checkout] Nieprawidłowe potwierdzenie:", error);
    return NextResponse.json({ error: "Potwierdzenie płatności wygasło. Otwórz link otrzymany e-mailem." }, { status: 400 });
  }
}
