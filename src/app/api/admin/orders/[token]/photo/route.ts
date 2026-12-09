import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { signedStorageUrl } from "@/lib/storage";

export const runtime = "nodejs";

/** "Karta ze zdjęcia" for the admin: ?part=recipient | self (the faces cut from the photos) | card. */
export async function GET(req: NextRequest, context: { params: Promise<{ token: string }> }) {
  if (!(await getAuthenticatedAdminUser())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }
  const { token } = await context.params;
  const order = await orderStore.findByTokenHashAsync(token);
  if (!order) return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  const part = req.nextUrl.searchParams.get("part");
  const path = part === "recipient" ? order.photo?.recipient : part === "self" ? order.photo?.self
    : part === "card" ? order.assets?.photoCard ?? (order.photo ? order.assets?.baseImage : undefined) : undefined;
  if (!path) return NextResponse.json({ error: order.photo?.deletedAt ? "Zdjęcia zostały już usunięte." : "Brak pliku." }, { status: 404 });
  const url = await signedStorageUrl(path, 60 * 10);
  if (!url) return NextResponse.json({ error: "Nie udało się otworzyć pliku." }, { status: 502 });
  return NextResponse.redirect(url);
}
