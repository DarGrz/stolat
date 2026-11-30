import { NextRequest, NextResponse } from "next/server";
import { confirmationCookieName, decodeEventConfirmation } from "@/lib/checkout-confirmation";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  let orderId: string;
  try {
    const eventId = request.nextUrl.searchParams.get("e") ?? "";
    const value = request.cookies.get(confirmationCookieName(eventId))?.value;
    if (!value) return NextResponse.json({ error: "Brak potwierdzenia płatności." }, { status: 401 });
    orderId = decodeEventConfirmation(value, eventId).orderId;
  } catch (error) {
    console.error("[meta] Nieprawidłowe potwierdzenie zakupu:", error);
    return NextResponse.json({ error: "Nieprawidłowe potwierdzenie płatności." }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    console.error("[meta] Brak konfiguracji Supabase dla pomiaru zakupów.");
    return NextResponse.json({ error: "Pomiar zakupów jest niedostępny." }, { status: 503 });
  }
  const { error } = await supabase.from("meta_purchase_events").insert({ order_id: orderId });
  if (error?.code === "23505") return NextResponse.json({ claimed: false });
  if (error) {
    console.error("[meta] Nie udało się zapisać zdarzenia zakupu:", error.message);
    return NextResponse.json({ error: "Nie udało się zapisać zdarzenia zakupu." }, { status: 503 });
  }
  return NextResponse.json({ claimed: true });
}
