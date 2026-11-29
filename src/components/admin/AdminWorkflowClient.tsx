"use client";

import { useState } from "react";
import { formatPricePln } from "@/lib/config";
import type { OrderRecord } from "@/types/order";

const STAGE_LABELS: Record<string, string> = {
  lyrics: "Tekst i muzyka",
  music: "Muzyka",
  graphic: "Grafika i klip",
  video: "Klip wideo",
  render: "Montaż",
  youtube: "YouTube",
  email: "E-mail do klienta",
};

function costSummary(order: OrderRecord): string {
  const items = order.costs?.items ?? [];
  if (items.length === 0) return "—";
  const by: Record<string, number> = {};
  for (const i of items) by[i.provider] = (by[i.provider] ?? 0) + i.usd;
  return Object.entries(by)
    .map(([p, usd]) => `${p} $${usd.toFixed(3)}`)
    .join(" · ");
}

export function AdminWorkflowClient({ initialOrders }: { initialOrders: OrderRecord[] }) {
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [stageByOrder, setStageByOrder] = useState<Record<string, string>>({});

  async function resumeFrom(token: string, stage: string) {
    setBusyToken(token);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume_from", stage }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; order?: OrderRecord };
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.tokenHash === token ? data.order! : o)));
      }
      setFeedback(
        res.ok
          ? `Wznowiono etap „${STAGE_LABELS[stage]}” dla ${token.slice(0, 6)} — produkcja toczy się automatycznie.`
          : `Błąd (${token.slice(0, 6)}): ${data.error || "Nieznany błąd"}`
      );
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
              <th className="py-2 pr-4">Kwota / koszt</th>
              <th className="py-2">Wznów etap</th>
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
                  <td className="py-3 pr-4 text-xs">
                    <div className="text-sm">{formatPricePln(order.amountGrosze)}</div>
                    <div className="mt-1 font-semibold text-[#ffe0a2]">
                      {order.costs ? `$${order.costs.totalUsd.toFixed(3)}` : "—"}
                    </div>
                    <div className="text-white/55 max-w-[14rem]">{costSummary(order)}</div>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={stageByOrder[order.tokenHash] ?? "video"}
                        onChange={(e) => setStageByOrder((p) => ({ ...p, [order.tokenHash]: e.target.value }))}
                        className="rounded-lg bg-[#0b1b2b] border border-[#d8b06a]/40 px-2 py-1.5 text-xs text-white"
                      >
                        {Object.entries(STAGE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy || order.paymentStatus !== "paid"}
                        onClick={() => resumeFrom(order.tokenHash, stageByOrder[order.tokenHash] ?? "video")}
                        className="rounded-lg bg-[#d8b06a] px-2.5 py-1.5 text-xs font-bold text-[#101a2b] hover:bg-[#ffe0a2] disabled:opacity-40"
                      >
                        Wznów
                      </button>
                    </div>
                    {order.youtubeResult?.url && (
                      <a href={order.youtubeResult.url} target="_blank" rel="noreferrer" className="mt-1.5 block text-xs underline text-[#ffe0a2]">
                        YouTube ↗
                      </a>
                    )}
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
