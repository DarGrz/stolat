import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { signedStorageUrl } from "@/lib/storage";
import { AudioOnlyClient, type AudioOnlySong } from "@/components/admin/AudioOnlyClient";
import "@/components/marketing/landing.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sama piosenka", robots: { index: false, follow: false } };

const OCCASIONS: Record<string, string> = { urodziny: "Urodziny", imieniny: "Imieniny" };

/** The customer's questions, but only the song: lyrics and music in the saved style, as an MP3 to download. */
export default async function AdminAudioOnlyPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const orders = (await orderStore.listAllAsync())
    .filter((o) => o.audioOnly)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
  const songs: AudioOnlySong[] = await Promise.all(orders.map(async (o) => {
    const fileBase = `${o.lyricsResult?.title || `Sto-lat-${o.recipientName}`}`.replace(/[^\p{L}\p{N}-]+/gu, "-");
    const [download, listen] = o.assets?.mp3
      ? await Promise.all([
        signedStorageUrl(o.assets.mp3, 60 * 60 * 24, `${fileBase}.mp3`),
        signedStorageUrl(o.assets.mp3, 60 * 60 * 24),
      ])
      : [null, null];
    return {
      id: o.id,
      recipient: o.recipientName,
      occasion: OCCASIONS[o.occasionType] ?? o.customOccasion ?? "Bez okazji",
      title: o.lyricsResult?.title ?? null,
      state: o.productionState ?? "paid",
      error: o.productionState === "failed" ? o.lastError ?? "Nie udało się." : null,
      createdAt: o.createdAt,
      download,
      listen,
    };
  }));
  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Sama piosenka</h1>
            <p className="admin-muted text-sm mt-1">Te same pytania co u klienta. Powstaje tylko piosenka w zapisanym stylu, a MP3 pobierasz z listy (zwykle po 2–4 minutach).</p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        <AudioOnlyClient songs={songs} />
      </div>
    </div>
  );
}
