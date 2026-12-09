import { NextResponse } from "next/server";
import { getActiveAiConfig } from "@/lib/ai-config/store";
import { checkPhoto, normalizePhoto, saveUpload } from "@/lib/photo-card";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** The browser scales the photo down first; anything bigger is not from our form. */
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * "Karta ze zdjęcia": the order form sends a photo (JPEG body). It is checked (faces, no children,
 * no nudity, no public figures or photos from the internet) and kept for a day; the answer lists
 * the faces so the customer can point at the right person. The order takes the face it needs.
 */
export async function POST(request: Request) {
  const limit = rateLimit(`photo:${getClientIp(request)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Zbyt wiele zdjęć. Spróbuj ponownie za jakiś czas." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length || body.length > MAX_BYTES) {
    return NextResponse.json({ error: "To zdjęcie jest za duże albo uszkodzone. Wybierz inne." }, { status: 400 });
  }
  let photo: Awaited<ReturnType<typeof normalizePhoto>>;
  try {
    photo = await normalizePhoto(body);
  } catch {
    return NextResponse.json({ error: "Nie udało się odczytać zdjęcia. Wybierz zdjęcie JPG lub PNG." }, { status: 400 });
  }
  try {
    const cfg = (await getActiveAiConfig()).config;
    const check = await checkPhoto(cfg, photo.image, photo.width, photo.height);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 422 });
    const id = await saveUpload(photo.image, check);
    return NextResponse.json({ id, faces: check.faces, width: check.width, height: check.height });
  } catch (err) {
    console.error("[photo] check failed:", err);
    return NextResponse.json({ error: "Nie udało się sprawdzić zdjęcia. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}
