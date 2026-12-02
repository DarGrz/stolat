"use client";

import { useMemo, useState } from "react";
import { nameKey } from "@/lib/names";
import { RedoOrderForm } from "@/components/admin/RedoOrderForm";
import { formatPricePln } from "@/lib/config";
import { eligibleForFacebook } from "@/lib/facebook-publication";
import type { OrderRecord } from "@/types/order";
import { sourceLabel } from "@/lib/attribution";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { FacebookPublication } from "@/workflows/production/facebook";

const SOCIAL_LABELS: Record<FacebookPublication["kind"], { name: string; target: string }> = {
  video: { name: "Facebook film", target: "Facebooka" },
  reel: { name: "Facebook rolka", target: "Facebooka" },
  instagram: { name: "Instagram rolka", target: "Instagrama" },
};

const STAGE_LABELS: Record<string, string> = {
  lyrics: "Tekst i muzyka",
  music: "Muzyka",
  graphic: "Grafika i klip",
  video: "Klip wideo",
  render: "Montaż",
  youtube: "YouTube",
  youtube_short: "YouTube Short",
  email: "E-mail do klienta",
};

/**
 * The stage to resume by default: the first piece of the film that is still missing
 * (so a failed e-mail suggests "E-mail do klienta", not a new clip).
 */
function suggestedStage(order: OrderRecord): string {
  const a = order.assets;
  if (!order.lyricsResult) return "lyrics";
  // The MP3 file is written by the montage; finished music is the completed Kie job.
  if (order.musicJob?.status !== "completed" && !a?.mp3) return "music";
  if (!a?.baseImage) return "graphic";
  if (!a?.scenes?.length) return "video";
  if (!a?.video16x9) return "render";
  if (order.allowPublicDistribution && !order.youtubeResult?.videoId) return "youtube";
  if (!order.emailSentAt) return "email";
  return "render";
}

function costSummary(order: OrderRecord): string {
  const items = order.costs?.items ?? [];
  if (items.length === 0) return "—";
  const by: Record<string, number> = {};
  for (const i of items) by[i.provider] = (by[i.provider] ?? 0) + i.usd;
  return Object.entries(by)
    .map(([p, usd]) => `${p} $${usd.toFixed(3)}`)
    .join(" · ");
}

/** Short device name from the browser's user agent. */
function deviceName(ua?: string): string | undefined {
  if (!ua) return undefined;
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "inne";
  const app = /FBAN|FBAV|FB_IAB/.test(ua) ? " · apka Facebook" : /Instagram/.test(ua) ? " · apka Instagram" : /TikTok|musical_ly/i.test(ua) ? " · apka TikTok" : "";
  return os + app;
}

/** E-mail, IP, device and source of the buyer, and how many other orders share the e-mail or IP. */
function BuyerInfo({ order, orders }: { order: OrderRecord; orders: OrderRecord[] }) {
  if (order.createdByAdmin) return null;
  const v = order.visitor;
  const email = order.email?.trim().toLowerCase();
  const sameEmail = email ? orders.filter((o) => o.id !== order.id && o.email?.trim().toLowerCase() === email).length : 0;
  const sameIp = v?.ip ? orders.filter((o) => o.id !== order.id && o.visitor?.ip === v.ip).length : 0;
  return (
    <div className="mt-1.5 space-y-0.5 text-xs font-normal">
      <div className="wrap-anywhere">{order.email}</div>
      <div className="admin-muted">
        {new Date(order.createdAt).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
        {v?.ip ? ` · IP ${v.ip}` : ""}
        {deviceName(v?.userAgent) ? ` · ${deviceName(v?.userAgent)}` : ""}
      </div>
      <div>
        Źródło: <span className="font-semibold">{v ? sourceLabel(v) : "brak danych"}</span>
        {v?.referrer && v.referrer !== v.source ? <span className="admin-muted"> (z {v.referrer})</span> : null}
      </div>
      {(sameEmail > 0 || sameIp > 0) && (
        <div className="font-semibold text-amber-900">
          {[sameEmail && `ten sam e-mail: ${sameEmail} inne`, sameIp && `to samo IP: ${sameIp} inne`].filter(Boolean).join(" · ")}
        </div>
      )}
      {/* Orders from the step-by-step form (they carry `visitor`) get name forms from the names table. */}
      {v && !order.nameForms && (
        <div className="font-semibold text-amber-900">
          Imię spoza słownika ({order.recipientType === undefined ? "płeć nieznana" : order.recipientType}): sprawdź odmianę w tekście i na kartce
        </div>
      )}
    </div>
  );
}

export function AdminWorkflowClient({ initialOrders, facebookPublications }: { initialOrders: OrderRecord[]; facebookPublications: FacebookPublication[] }) {
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  // Pick up orders created in the form above after router.refresh().
  const [seen, setSeen] = useState(initialOrders);
  if (seen !== initialOrders) {
    setSeen(initialOrders);
    setOrders(initialOrders);
  }
  const [facebook, setFacebook] = useState(facebookPublications);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [stageByOrder, setStageByOrder] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  // Live search: every word must appear somewhere in the order (Polish letters optional).
  const shown = useMemo(() => {
    const words = nameKey(query).split(/\s+/).filter(Boolean);
    if (!words.length) return orders;
    return orders.filter((o) => {
      const text = nameKey([
        o.recipientName, o.senderName, o.email, o.lyricsResult?.title, o.id, o.tokenHash.slice(0, 12),
        o.occasionType, o.customOccasion, o.paymentStatus, o.productionState, o.fulfillmentStatus,
        o.recipientType, o.visitor?.ip, o.visitor ? sourceLabel(o.visitor) : "", o.visitor?.referrer,
        new Date(o.createdAt).toLocaleDateString("pl-PL"), o.createdByAdmin ? "admin" : "klient",
        o.jobIds?.payu ? "payu" : "", o.youtubeResult?.videoId,
      ].filter(Boolean).join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [orders, query]);

  async function retryFacebook(order: OrderRecord, kind: FacebookPublication["kind"]) {
    setBusyToken(order.tokenHash);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_facebook", kind }),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback(`Błąd (${SOCIAL_LABELS[kind].name}): ${data.error || "Nie udało się wznowić publikacji."}`);
        return;
      }
      setFacebook((items) => items.map((item) =>
        item.order_id === order.id && item.kind === kind ? { ...item, state: "pending", last_error: null } : item,
      ));
      setFeedback(`${SOCIAL_LABELS[kind].name}: publikacja ponownie dodana do kolejki.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  async function resumeFrom(token: string, stage: string) {
    setBusyToken(token);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume_from", stage }),
      });
      if (redirectIfSessionExpired(res)) return;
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
      <p className="admin-muted text-sm">
        Brak zamówień w bieżącej sesji. Złóż testowe zamówienie na stronie głównej.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div role="status" className="admin-notice rounded-xl px-4 py-2.5 text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Szukaj: imię, e-mail, IP, tytuł, źródło, data (2.12.2026), paid / pending…"
          aria-label="Szukaj zamówień"
          className="admin-field w-full max-w-xl px-3 py-2 text-sm"
        />
        <span className="admin-muted text-sm">
          {query.trim() ? `Znaleziono ${shown.length} z ${orders.length}` : `${orders.length} zamówień`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="text-sm">
            <tr>
              <th className="py-2 pr-4">Solenizant</th>
              <th className="py-2 pr-4">Okazja</th>
              <th className="py-2 pr-4">Płatność / Zgoda</th>
              <th className="py-2 pr-4">Stan produkcji</th>
              <th className="py-2 pr-4">Kwota / koszt</th>
              <th className="py-2">Wznów etap</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((order) => {
              const isBusy = busyToken === order.tokenHash;
              const state = order.productionState || order.fulfillmentStatus;
              return (
                <tr key={order.id} className="align-top">
                  <td className="py-3 pr-4 font-semibold">
                    {order.recipientName}
                    {order.lyricsResult?.title && (
                      <div className="admin-muted font-normal mt-0.5">
                        {order.lyricsResult.title}
                      </div>
                    )}
                    <BuyerInfo order={order} orders={orders} />
                  </td>
                  <td className="py-3 pr-4">{order.occasionType}</td>
                  <td className="py-3 pr-4">
                    <div>{order.paymentStatus}</div>
                    <div className={order.allowPublicDistribution ? "text-emerald-800" : "text-amber-900"}>
                      {order.allowPublicDistribution ? "Zgoda YT: TAK" : "Zgoda YT: BRAK"}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="admin-stage inline-block rounded-full px-2.5 py-0.5 font-semibold">
                      {state}
                    </span>
                    {order.publishHold && (
                      <div className="mt-1 font-semibold text-amber-900 max-w-xs wrap-anywhere">Nie opublikowano (moderacja): {order.publishHold}</div>
                    )}
                    {order.lastError && (
                      <div className="mt-1 text-red-800 max-w-xs wrap-anywhere">{order.lastError}</div>
                    )}
                    {order.youtubeShortResult?.status === "failed" && (
                      <div className="mt-1 text-red-800 max-w-xs wrap-anywhere">
                        YouTube Short: {order.youtubeShortResult.error || "Nie udało się przesłać."}
                      </div>
                    )}
                    {facebook.filter((item) => item.order_id === order.id).map((item) => (
                      <div key={item.kind} className="mt-1 text-xs">
                        {SOCIAL_LABELS[item.kind].name}: {
                          {
                            pending: "oczekuje",
                            uploading: "wysyłanie",
                            submitted: `przesłano do ${SOCIAL_LABELS[item.kind].target}`,
                            failed: "błąd",
                            needs_review: "wymaga sprawdzenia",
                          }[item.state]
                        }
                        {item.last_error && <div className="text-red-800 max-w-xs wrap-anywhere">{item.last_error}</div>}
                        {(item.state === "pending" || item.state === "failed") && eligibleForFacebook(order, item.kind) && (
                          <button type="button" disabled={isBusy} onClick={() => retryFacebook(order, item.kind)} className="admin-accent ml-1 underline">
                            Ponów
                          </button>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="text-sm">{order.createdByAdmin ? "Admin · gratis" : formatPricePln(order.amountGrosze)}</div>
                    <div className="admin-accent mt-1 font-semibold">
                      {order.costs ? `$${order.costs.totalUsd.toFixed(3)}` : "—"}
                    </div>
                    <div className="admin-muted max-w-[14rem]">{costSummary(order)}</div>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={stageByOrder[order.tokenHash] ?? suggestedStage(order)}
                        onChange={(e) => setStageByOrder((p) => ({ ...p, [order.tokenHash]: e.target.value }))}
                        aria-label={`Etap do wznowienia: ${order.recipientName}`}
                        className="admin-field px-2 py-2 text-sm"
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
                        onClick={() => resumeFrom(order.tokenHash, stageByOrder[order.tokenHash] ?? suggestedStage(order))}
                        className="admin-primary px-3 py-2 text-sm"
                      >
                        Wznów
                      </button>
                    </div>
                    {order.youtubeResult?.url && (
                      <a href={order.youtubeResult.url} target="_blank" rel="noreferrer" className="admin-accent mt-1.5 block underline">
                        YouTube ↗
                      </a>
                    )}
                    {order.redo && (
                      <div className="mt-1.5 text-xs font-semibold text-amber-900">
                        Poprawione i wysłane ponownie{order.redo.count > 1 ? ` (${order.redo.count}×)` : ""}: {new Date(order.redo.at).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
                      </div>
                    )}
                    <RedoOrderForm
                      order={order}
                      onDone={(updated, message) => {
                        if (updated) setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                        setFeedback(message);
                      }}
                    />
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
