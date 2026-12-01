import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { listAiConfigVersions, type AiConfigVersionSummary } from "@/lib/ai-config/store";
import { AiConfigClient } from "@/components/admin/AiConfigClient";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Konfiguracja AI", robots: { index: false, follow: false } };

export default async function AiConfigPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");

  let versions: AiConfigVersionSummary[] = [];
  let loadError: string | null = null;
  try {
    versions = await listAiConfigVersions();
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Nie udało się pobrać konfiguracji.";
  }

  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Konfiguracja AI</h1>
            <p className="admin-muted text-sm mt-1">
              Prompty, modele i parametry produkcji. Zmiany zapisują się jako nowa wersja i działają od kolejnej
              rozpoczętej produkcji — bez wdrażania. Zamówienia w toku zostają przy swojej wersji.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
            <AdminLogoutButton />
          </div>
        </header>
        {loadError ? (
          <p className="admin-card rounded-xl p-5 text-red-800">
            {loadError} Jeśli to pierwsze uruchomienie, wykonaj w Supabase migrację 0011_ai_config_versions.sql.
          </p>
        ) : (
          <AiConfigClient initialVersions={versions} />
        )}
      </div>
    </div>
  );
}
