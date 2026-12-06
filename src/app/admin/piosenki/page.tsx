import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { orderStore } from "@/lib/orders-store";
import { AdminCreateSongForm } from "@/components/admin/AdminCreateSongForm";
import { AdminWorkflowClient } from "@/components/admin/AdminWorkflowClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Piosenki Sto Lat Ci", robots: { index: false, follow: false } };

/**
 * Songs without wishes, sung by the band "Sto Lat Ci": the form and the songs made with it,
 * where the lyrics and the song are approved before the card and the film.
 */
export default async function AdminSongsPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  const songs = (await orderStore.listAllAsync()).filter((o) => o.freeSong);
  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Piosenki Sto Lat Ci</h1>
            <p className="admin-muted text-sm mt-1">
              Piosenka zespołu Sto Lat Ci na dowolny temat, bez życzeń. Najpierw powstaje tekst i muzyka; karta i teledysk dopiero po Twoim zatwierdzeniu poniżej.
            </p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>

        <section className="admin-card rounded-2xl p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-4">Nowa piosenka</h2>
          <AdminCreateSongForm />
        </section>

        <section className="admin-card rounded-2xl p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-4">Piosenki — do zatwierdzenia i gotowe</h2>
          {songs.length ? (
            <AdminWorkflowClient initialOrders={songs} facebookPublications={[]} />
          ) : (
            <p className="admin-muted text-sm">Nie ma jeszcze żadnej piosenki.</p>
          )}
        </section>
      </div>
    </div>
  );
}
