"use client";

import React, { useEffect, useState } from "react";
import { SparklesIcon, MusicalNoteIcon, CheckCircleIcon } from "@heroicons/react/24/solid";
import type { OrderRecord } from "@/types/order";

const STAGES = [
  { key: "awaiting_payment", label: "Oczekiwanie na potwierdzenie płatności" },
  { key: "queued", label: "Zamówienie w kolejce do realizacji" },
  { key: "generating_lyrics", label: "Tworzenie spersonalizowanego tekstu piosenki" },
  { key: "generating_assets", label: "Nagrywanie muzyki i przygotowanie scen wideo" },
  { key: "rendering", label: "Montaż teledysku Full HD i pliku MP3" },
  { key: "completed", label: "Gotowe do obejrzenia i pobrania" },
] as const;

const PAYMENT_LABELS: Record<OrderRecord["paymentStatus"], string> = {
  pending: "Oczekuje na płatność",
  paid: "Opłacone",
  failed: "Płatność nieudana",
  refunded: "Zwrócone",
};

interface OrderStatusClientProps {
  token: string;
  initialOrder: Omit<OrderRecord, "email" | "tokenHash">;
}

export function OrderStatusClient({ token, initialOrder }: OrderStatusClientProps) {
  const [order, setOrder] = useState(initialOrder);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep payment / fulfillment status fresh while the order is in progress.
  const isFinal = ["completed", "failed", "cancelled", "partially_completed"].includes(
    order.fulfillmentStatus
  );
  useEffect(() => {
    if (isFinal) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(token)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as Pick<OrderRecord, "paymentStatus" | "fulfillmentStatus">;
        setOrder((prev) =>
          prev.paymentStatus === data.paymentStatus && prev.fulfillmentStatus === data.fulfillmentStatus
            ? prev
            : { ...prev, paymentStatus: data.paymentStatus, fulfillmentStatus: data.fulfillmentStatus }
        );
      } catch {
        // network hiccup — try again on the next tick
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [token, isFinal]);

  async function handleRunPipeline() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}/run`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Nie udało się uruchomić realizacji zamówienia.");
        setRunning(false);
        return;
      }
      setOrder((prev) => ({
        ...prev,
        paymentStatus: data.paymentStatus,
        fulfillmentStatus: data.fulfillmentStatus,
        lyricsResult: data.lyricsResult
          ? {
              provider: data.lyricsResult.provider,
              title: data.lyricsResult.title,
              lyrics: "",
              musicPrompt: "",
              animationPrompt: "",
              mood: data.lyricsResult.mood,
            }
          : prev.lyricsResult,
        musicJob: data.musicJob
          ? {
              provider: data.musicJob.provider,
              providerJobId: "",
              status: data.musicJob.status,
              audioUrl: data.musicJob.audioUrl,
              licenseVersion: "",
            }
          : prev.musicJob,
        youtubeResult: data.youtubeResult,
      }));
    } catch {
      setError("Błąd połączenia z serwerem.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#0b1b2b] border border-white/10 p-4 text-sm text-white/85 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p>
            <span className="text-white/60">Status płatności:</span>{" "}
            <strong className="text-[#ffe0a2]">{PAYMENT_LABELS[order.paymentStatus]}</strong>
          </p>
          <p>
            <span className="text-white/60">Publikacja:</span>{" "}
            <strong>
              {order.allowPublicDistribution
                ? "Publiczny teledysk na kanale StoLatCi.pl"
                : "Prywatna realizacja zamówienia"}
            </strong>
          </p>
        </div>

        {order.paymentStatus === "paid" && order.fulfillmentStatus === "queued" && (
          <button
            type="button"
            onClick={handleRunPipeline}
            disabled={running}
            className="btn-gold px-5 py-2.5 text-sm disabled:opacity-60"
          >
            <SparklesIcon className="h-4 w-4" />
            <span>{running ? "Uruchamianie…" : "Rozpocznij realizację"}</span>
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-lg bg-red-950/60 border border-red-400/40 px-4 py-2.5 text-xs text-red-200">
          {error}
        </p>
      )}

      <div>
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#d8b06a] mb-3">
          Etapy realizacji
        </h2>
        <ol className="space-y-2">
          {STAGES.map((stage, index) => {
            const active = order.fulfillmentStatus === stage.key;
            return (
              <li
                key={stage.key}
                className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${
                  active
                    ? "border-[#d8b06a] bg-[#122a45] text-[#ffe0a2] font-bold"
                    : "border-white/10 bg-white/5 text-white/70"
                }`}
              >
                <span className="grid place-items-center h-6 w-6 rounded-full border border-current text-xs shrink-0">
                  {active && stage.key === "completed" ? (
                    <CheckCircleIcon className="h-4 w-4" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span>{stage.label}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {(order.lyricsResult?.title || order.youtubeResult?.url || order.musicJob?.audioUrl) && (
        <div className="rounded-2xl border border-[#d8b06a]/40 bg-[#0b1b2b] p-5 space-y-4">
          {order.lyricsResult?.title && (
            <div className="border-b border-white/10 pb-3">
              <p className="text-xs uppercase tracking-wider text-[#d8b06a] font-bold">
                Tytuł Twojej piosenki
              </p>
              <h2 className="text-lg font-extrabold text-[#ffe0a2] flex items-center gap-2 mt-1">
                <MusicalNoteIcon className="h-5 w-5" />
                <span>{order.lyricsResult.title}</span>
              </h2>
            </div>
          )}

          <div className="space-y-2 text-sm text-white/85">
            {order.youtubeResult?.url ? (
              <p>
                <span className="text-white/60">Teledysk wideo:</span>{" "}
                <a
                  href={order.youtubeResult.url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold text-[#ffe0a2]"
                >
                  Obejrzyj na YouTube
                </a>
              </p>
            ) : (
              <p className="text-xs text-white/70">
                Gdy tylko teledysk zostanie zmontowany i opublikowany, otrzymasz gotowy link na swój adres e-mail.
              </p>
            )}

            {order.musicJob?.audioUrl && (
              <div className="pt-2">
                <p className="text-xs text-white/60 mb-1.5">Podgląd audio (MP3):</p>
                <audio src={order.musicJob.audioUrl} controls className="w-full h-10" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
