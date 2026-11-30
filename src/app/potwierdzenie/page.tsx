import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { CheckoutConfirmation } from "@/components/order/CheckoutConfirmation";
import { confirmationCookieName, decodeEventConfirmation } from "@/lib/checkout-confirmation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Potwierdzenie zamówienia", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function CheckoutConfirmationPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const eventId = (await searchParams).e ?? "";
  let cookieName: string;
  try {
    cookieName = confirmationCookieName(eventId);
  } catch (error) {
    console.error("[checkout] Nieprawidłowy identyfikator potwierdzenia:", error);
    redirect("/");
  }
  const value = (await cookies()).get(cookieName)?.value;
  if (!value) redirect("/");
  let confirmation;
  try {
    confirmation = decodeEventConfirmation(value, eventId);
  } catch (error) {
    console.error("[checkout] Nieprawidłowe potwierdzenie:", error);
    return <p>Potwierdzenie płatności wygasło. Otwórz link otrzymany e-mailem.</p>;
  }
  return <CheckoutConfirmation eventId={eventId} amountGrosze={confirmation.amountGrosze} />;
}
