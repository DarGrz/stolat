import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";
import { ShortLinksClient, type ShortLink } from "@/components/admin/ShortLinksClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Powiązania YouTube", robots: { index: false, follow: false } };

/**
 * Shorts and their full films. YouTube's API cannot set a Short's "related video", so this
 * page gives one-click links into YouTube Studio and keeps track of what was linked.
 */
export default async function YouTubeLinksPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  const orders = await orderStore.listAllAsync();
  const links: ShortLink[] = orders
    .filter((o) => o.youtubeShortResult?.videoId && o.youtubeResult?.videoId)
    .map((o) => ({
      token: o.tokenHash,
      recipientName: o.recipientName,
      createdAt: o.createdAt,
      shortId: o.youtubeShortResult!.videoId!,
      fullId: o.youtubeResult!.videoId!,
      fullTitle: o.lyricsResult?.title ?? "",
      linkedAt: o.youtubeShortResult?.relatedLinkedAt ?? null,
    }));

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Powiązania YouTube</h1>
            <p className="admin-muted text-sm mt-1 max-w-3xl">
              Pod Shortem pojawia się klikalny odnośnik do pełnego teledysku, gdy ustawisz go jako „Powiązany film”.
              API YouTube na to nie pozwala, więc robi się to ręcznie: otwórz Shorta w Studio, w polu „Powiązany film”
              wklej skopiowany tytuł lub link pełnego filmu, zapisz i odhacz tutaj.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
            <AdminLogoutButton />
          </div>
        </header>
        <ShortLinksClient initial={links} />
      </div>
    </div>
  );
}
