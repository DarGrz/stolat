import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { decryptSecret } from "@/lib/security/crypto";

export const runtime = "nodejs";

/**
 * The customer's order page, opened from the panel: the raw token is decrypted here, so it never
 * reaches the panel's list of orders.
 */
export async function GET(req: Request, context: { params: Promise<{ token: string }> }) {
  if (!(await getAuthenticatedAdminUser())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }
  const { token } = await context.params;
  const order = await orderStore.findByTokenHashAsync(token);
  if (!order) return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });
  if (!order.accessTokenEnc) return NextResponse.json({ error: "To zamówienie nie ma zapisanego linku do strony." }, { status: 404 });
  return NextResponse.redirect(new URL(`/zamowienie/${encodeURIComponent(decryptSecret(order.accessTokenEnc))}`, req.url));
}
