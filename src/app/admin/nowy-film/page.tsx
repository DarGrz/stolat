import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { OrderForm } from "@/components/generator/OrderForm";
import "@/components/marketing/landing.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nowy film jak klient", robots: { index: false, follow: false } };

/** The customer's order form in the panel: the same steps and choices, no payment. */
export default async function AdminCustomerFlowPage() {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) redirect("/admin/login");
  return (
    <div className="p-4 sm:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <p className="admin-muted break-all text-sm font-semibold">StoLatCi.pl Admin · {admin.email}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Nowy film jak klient</h1>
            <p className="admin-muted text-sm mt-1">Te same kroki co w formularzu na stronie. Film powstaje bez płatności, a na końcu widzisz stronę zamówienia jak klient.</p>
          </div>
          <Link href="/admin" className="admin-secondary px-4 py-2 text-sm">← Zamówienia</Link>
        </header>
        <div className="gift-site rounded-2xl p-3 sm:p-6">
          <OrderForm admin />
        </div>
      </div>
    </div>
  );
}
