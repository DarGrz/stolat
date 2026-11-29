"use client";

import { useState } from "react";
import { formatPricePln } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

export function AdminWorkflowClient({ initialOrders }: { initialOrders: OrderRecord[] }) {
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function runAction(
    token: string,
    action:
      | "start_production"
      | "approve_audio_and_render"
      | "publish_and_send_email"
      | "retry_video_and_send_email",
    selectedTrackIndex?: number
  ) {
    setBusyToken(token);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, selectedTrackIndex }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; order?: OrderRecord; alreadySent?: boolean };
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.tokenHash === token ? data.order! : o)));
      }
      if (!res.ok) {
        setFeedback(`Błąd (${token.slice(0, 6)}): ${data.error || "Nieznany błąd"}`);
      } else if (data.alreadySent) {
        setFeedback(`Mail dla zamówienia ${token.slice(0, 6)} był już wcześniej wysłany (idempotentnie).`);
      } else {
        setFeedback(`Wykonano akcję "${action}" dla ${token.slice(0, 6)}.`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  if (orders.length === 0) {
    return (
      <p className="text-sm text-white/65">
        Brak zamówień w bieżącej sesji. Złóż testowe zamówienie na stronie głównej.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="rounded-xl border border-[#d8b06a]/40 bg-[#122a45] px-4 py-2.5 text-xs font-semibold text-[#ffe0a2]">
          {feedback}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/10 text-xs text-white/60">
            <tr>
              <th className="py-2 pr-4">Solenizant</th>
              <th className="py-2 pr-4">Okazja</th>
              <th className="py-2 pr-4">Płatność / Zgoda</th>
              <th className="py-2 pr-4">Stan produkcji</th>
              <th className="py-2 pr-4">Kwota</th>
              <th className="py-2">Akcje (3 kliknięcia)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {orders.map((order) => {
              const isBusy = busyToken === order.tokenHash;
              const state = order.productionState || order.fulfillmentStatus;
              return (
                <tr key={order.id} className="align-top">
                  <td className="py-3 pr-4 font-semibold">
                    {order.recipientName}
                    {order.lyricsResult?.title && (
                      <div className="text-xs font-normal text-[#ffe0a2]/80 mt-0.5">
                        {order.lyricsResult.title}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-4">{order.occasionType}</td>
                  <td className="py-3 pr-4 text-xs">
                    <div>{order.paymentStatus}</div>
                    <div className={order.allowPublicDistribution ? "text-emerald-300" : "text-amber-300"}>
                      {order.allowPublicDistribution ? "Zgoda YT: TAK" : "Zgoda YT: BRAK"}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-[#ffe0a2]">
                      {state}
                    </span>
                    {order.lastError && (
                      <div className="mt-1 text-red-300 max-w-xs">{order.lastError}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4">{formatPricePln(order.amountGrosze)}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy || order.paymentStatus !== "paid"}
                        onClick={() => runAction(order.tokenHash, "start_production")}
                        className="rounded-lg bg-[#122a45] border border-[#d8b06a]/50 px-2.5 py-1.5 text-xs font-semibold text-[#ffe0a2] hover:bg-[#19385a] disabled:opacity-40"
                      >
                        1. Rozpocznij produkcję
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || !order.musicJob}
                        onClick={() =>
                          runAction(
                            order.tokenHash,
                            "approve_audio_and_render",
                            order.musicJob?.selectedTrackIndex ?? 0
                          )
                        }
                        className="rounded-lg bg-[#122a45] border border-[#d8b06a]/50 px-2.5 py-1.5 text-xs font-semibold text-[#ffe0a2] hover:bg-[#19385a] disabled:opacity-40"
                      >
                        2. Zatwierdź i renderuj
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || !order.allowPublicDistribution || Boolean(order.emailSentAt)}
                        onClick={() => runAction(order.tokenHash, "publish_and_send_email")}
                        className="rounded-lg bg-[#d8b06a] px-2.5 py-1.5 text-xs font-bold text-[#101a2b] hover:bg-[#ffe0a2] disabled:opacity-40"
                      >
                        {order.emailSentAt ? "3. Wysłano ✓" : "3. Opublikuj i wyślij"}
                      </button>
                      {(state === "failed" || state === "email_failed" || !order.emailSentAt) && (
                        <button
                          type="button"
                          disabled={isBusy || order.paymentStatus !== "paid" || !order.allowPublicDistribution}
                          onClick={() => runAction(order.tokenHash, "retry_video_and_send_email")}
                          className="rounded-lg bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          Ponów film + wyślij maila
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
