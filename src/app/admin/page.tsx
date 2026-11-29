import type { Metadata } from "next";
import Link from "next/link";
import { orderStore } from "@/lib/orders-store";
import { APP_CONFIG, formatPricePln } from "@/lib/config";

export const metadata: Metadata = {
  title: "Panel administracyjny",
  robots: { index: false, follow: false },
};

export default function AdminDashboardPage() {
  const orders = orderStore.listAll();
  const paidOrders = orders.filter((o) => o.paymentStatus === "paid");

  return (
    <div className="min-h-screen bg-[#081725] text-white p-6 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#d8b06a]">
              StoLatCi.pl Admin
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              Panel zarządzania
            </h1>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-[#d8b06a]/50 px-4 py-2 text-sm font-semibold text-[#ffe0a2] hover:bg-white/5"
          >
            ← Podgląd strony głównej
          </Link>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#0b1b2b] p-5">
            <p className="text-xs text-white/60">Zamówienia w sesji</p>
            <p className="text-2xl font-extrabold text-[#ffe0a2] mt-1">{orders.length}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0b1b2b] p-5">
            <p className="text-xs text-white/60">Opłacone zamówienia</p>
            <p className="text-2xl font-extrabold text-white mt-1">{paidOrders.length}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0b1b2b] p-5">
            <p className="text-xs text-white/60">Cena produktu</p>
            <p className="text-2xl font-extrabold text-white mt-1">{formatPricePln()}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0b1b2b] p-5">
            <p className="text-xs text-white/60">Dostawca muzyki</p>
            <p className="text-2xl font-extrabold text-[#d8b06a] mt-1 uppercase">
              {APP_CONFIG.musicProvider}
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0b1b2b] p-6">
          <h2 className="text-lg font-bold text-[#ffe0a2] mb-4">
            Ostatnie zamówienia
          </h2>
          {orders.length === 0 ? (
            <p className="text-sm text-white/65">
              Brak zamówień w bieżącej sesji. Złóż testowe zamówienie na stronie głównej.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-white/60">
                  <tr>
                    <th className="py-2 pr-4">Solenizant</th>
                    <th className="py-2 pr-4">Okazja</th>
                    <th className="py-2 pr-4">Płatność</th>
                    <th className="py-2 pr-4">Realizacja</th>
                    <th className="py-2">Kwota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className="py-2.5 pr-4 font-semibold">{order.recipientName}</td>
                      <td className="py-2.5 pr-4">{order.occasionType}</td>
                      <td className="py-2.5 pr-4">{order.paymentStatus}</td>
                      <td className="py-2.5 pr-4">{order.fulfillmentStatus}</td>
                      <td className="py-2.5">{formatPricePln(order.amountGrosze)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
