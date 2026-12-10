import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { signedStorageUrl } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * The order's song for the admin, also before payment: ?part=full (the whole song),
 * ?part=preview (the 30 s clip the customer hears; &v=2 the second version's clip) or
 * ?part=track&i=0|1 (one of the provider's two variants of the song), ?part=film (the finished
 * 16:9 film) or ?part=short (the 9:16 YouTube Short). &download=1 saves it as a file.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ token: string }> }) {
  if (!(await getAuthenticatedAdminUser())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }
  const { token } = await context.params;
  const order = await orderStore.findByTokenHashAsync(token);
  if (!order) return NextResponse.json({ error: "Nie znaleziono zamówienia." }, { status: 404 });

  const part = req.nextUrl.searchParams.get("part");
  const download = req.nextUrl.searchParams.get("download") === "1";
  // The finished films: only from our storage.
  if (part === "film" || part === "short") {
    const path = part === "film" ? order.assets?.video16x9 : order.assets?.short9x16;
    const name = `${part === "film" ? "Teledysk" : "Short"}-${order.recipientName}-${order.id.slice(0, 8)}`.replace(/[^\p{L}\p{N}-]+/gu, "-") + ".mp4";
    const url = path ? await signedStorageUrl(path, 60 * 60, download ? name : undefined) : null;
    return url ? NextResponse.redirect(url) : NextResponse.json({ error: "Film nie jest gotowy (albo został już usunięty)." }, { status: 404 });
  }
  const preview = part === "preview";
  const second = req.nextUrl.searchParams.get("v") === "2";
  const trackIndex = part === "track" ? Number(req.nextUrl.searchParams.get("i")) : null;
  const fileName = `${preview ? "Fragment" : "Piosenka"}${second || trackIndex === 1 ? "-wersja-2" : trackIndex === 0 ? "-wersja-1" : ""}-${order.recipientName}-${order.id.slice(0, 8)}`
    .replace(/[^\p{L}\p{N}-]+/gu, "-") + ".mp3";

  // Our own storage first (signed, short-lived link); a chosen variant only at the provider.
  const stored = trackIndex !== null ? undefined
    : preview ? (second ? order.assets?.audioPreviewAlt : order.assets?.audioPreview) : order.assets?.mp3 ?? order.assets?.sourceAudio;
  if (stored) {
    const url = await signedStorageUrl(stored, 60 * 60, download ? fileName : undefined);
    if (url) return NextResponse.redirect(url);
  }
  if (preview) return NextResponse.json({ error: "Fragment nie jest gotowy." }, { status: 404 });

  // Before payment the whole song exists only at the music provider.
  const job = order.musicJob;
  const source = trackIndex !== null
    ? job?.tracks?.[trackIndex]?.audioUrl
    : job?.tracks?.[job.selectedTrackIndex ?? 0]?.audioUrl || job?.audioUrl;
  if (!source) return NextResponse.json({ error: "Piosenka nie jest gotowa." }, { status: 404 });
  const res = await fetch(source, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!res?.ok || !res.body) {
    return NextResponse.json({ error: "Dostawca muzyki nie oddał pliku (link mógł wygasnąć)." }, { status: 502 });
  }
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "audio/mpeg",
      ...(res.headers.get("content-length") ? { "Content-Length": res.headers.get("content-length")! } : {}),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="song.mp3"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
