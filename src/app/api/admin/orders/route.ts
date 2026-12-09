import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { createAdminFilm, createAdminSong } from "@/lib/admin-film";
import { adminOrderSchema, adminSongSchema } from "@/lib/validation/admin-order";
import { startProduction } from "@/workflows/production/pipeline";

export const runtime = "nodejs";
// Production starts inside this request (see startProduction).
export const maxDuration = 300;

/** Creates a film without payment and starts the automatic production right away. */
export async function POST(req: Request) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin?.email) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { kind?: string } | null;
  if (body?.kind === "song") {
    const song = adminSongSchema.safeParse(body);
    if (!song.success) {
      return NextResponse.json({ error: song.error.issues[0]?.message || "Nieprawidłowe dane." }, { status: 400 });
    }
    try {
      const { order, rawToken } = await createAdminSong(song.data, admin.email);
      startProduction(order.id);
      console.info("[admin] free song created:", order.id, "by", admin.id);
      return NextResponse.json({ order, orderUrl: `/zamowienie/${rawToken}` }, { status: 201 });
    } catch (error) {
      console.error("[admin] creating free song failed:", error);
      return NextResponse.json({ error: "Nie udało się utworzyć piosenki." }, { status: 500 });
    }
  }
  const parsed = adminOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Nieprawidłowe dane." }, { status: 400 });
  }

  try {
    const { order, rawToken } = await createAdminFilm(parsed.data, admin.email);
    startProduction(order.id);
    console.info("[admin] film created without payment:", order.id, "by", admin.id);
    return NextResponse.json({ order, orderUrl: `/zamowienie/${rawToken}` }, { status: 201 });
  } catch (error) {
    console.error("[admin] creating film failed:", error);
    // A photo that can no longer be used (expired upload): its own message, like at checkout.
    if (parsed.data.photo && error instanceof Error && /zdjęci/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Nie udało się utworzyć zamówienia." }, { status: 500 });
  }
}
