"use client";

import React, { useState } from "react";
import { SparklesIcon, MusicalNoteIcon, CheckCircleIcon } from "@heroicons/react/24/solid";
import type { OrderRecord } from "@/types/order";

const STAGES = [
  { key: "awaiting_payment", label: "Oczekiwanie na potwierdzenie płatności" },
  { key: "queued", label: "Zamówienie w kolejce" },
  { key: "generating_lyrics", label: "Tworzenie spersonalizowanego tekstu (Gemini)" },
  { key: "generating_assets", label: "Generowanie muzyki (Suno / Mock) i animacji" },
  { key: "rendering", label: "Montaż teledysku MP4 i pliku MP3" },
  { key: "completed", label: "Gotowe do pobrania" },
] as const;

interface OrderStatusClientProps {
  token: string;
  initialOrder: Omit<OrderRecord, "email" | "tokenHash">;
}

export function OrderStatusClient({ token, initialOrder }: OrderStatusClientProps) {
  const [order, setOrder] = useState(initialOrder);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRunPipeline() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}/run`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Błąd uruchamiania generowania.");
        setRunning(false);
        return;
      }
      setOrder((prev) => ({
        ...prev,
        paymentStatus: data.paymentStatus,
        fulfillmentStatus: data.fulfillmentStatus,
        lyricsResult: data.lyricsResult,
        musicJob: data.musicJob,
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
            <strong className="text-[#ffe0a2]">{order.paymentStatus}</strong>
          </p>
          <p>
            <span className="text-white/60">Dystrybucja:</span>{" "}
            <strong>
              {order.allowPublicDistribution
                ? "Publiczna publikacja fragmentów dozwolona"
                : "Wyłącznie prywatne pliki i niepubliczny link YouTube"}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunPipeline}
          disabled={running}
          className="btn-gold px-5 py-2.5 text-sm disabled:opacity-60"
        >
          <SparklesIcon className="h-4 w-4" />
          <span>
            {running
              ? "Generowanie…"
              : order.lyricsResult
                ? "Wygeneruj ponownie (Test)"
                : "Uruchom generowanie (Test)"}
          </span>
        </button>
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

      {order.lyricsResult && (
        <div className="rounded-2xl border border-[#d8b06a]/40 bg-[#0b1b2b] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h2 className="text-lg font-extrabold text-[#ffe0a2] flex items-center gap-2">
              <MusicalNoteIcon className="h-5 w-5" />
              <span>{order.lyricsResult.title}</span>
            </h2>
            <span className="rounded-full bg-[#122a45] px-3 py-0.5 text-xs font-bold text-[#e8c98b] uppercase">
              Tekst: {order.lyricsResult.provider} · Muzyka: {order.musicJob?.provider || "mock"}
            </span>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-sm text-white/90 leading-relaxed bg-[#081725] rounded-xl p-4 border border-white/5">
            {order.lyricsResult.lyrics}
          </pre>

          <div className="grid gap-3 sm:grid-cols-2 text-xs text-white/75">
            <div className="rounded-lg bg-[#081725] p-3 border border-white/5">
              <p className="font-bold text-[#d8b06a] mb-1">Prompt muzyczny</p>
              <p>{order.lyricsResult.musicPrompt}</p>
            </div>
            <div className="rounded-lg bg-[#081725] p-3 border border-white/5">
              <p className="font-bold text-[#d8b06a] mb-1">Prompt animacji</p>
              <p>{order.lyricsResult.animationPrompt}</p>
            </div>
          </div>

          {order.musicJob && (
            <div className="text-xs text-white/75 flex flex-wrap gap-x-6 gap-y-1">
              <span>Job ID: {order.musicJob.providerJobId}</span>
              <span>Status muzyki: {order.musicJob.status}</span>
              <span>Licencja: {order.musicJob.licenseVersion}</span>
              <span>
                YouTube:{" "}
                {order.youtubeResult?.url ? (
                  <a href={order.youtubeResult.url} className="underline text-[#ffe0a2]">
                    {order.youtubeResult.url}
                  </a>
                ) : (
                  "oczekuje na konfigurację OAuth / render MP4"
                )}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
