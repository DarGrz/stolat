"use client";

import React, { useEffect, useState } from "react";
import { SparklesIcon, MusicalNoteIcon, CheckCircleIcon, PlayIcon, ArrowDownTrayIcon } from "@heroicons/react/24/solid";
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

export interface OrderMedia {
  previewUrl: string | null;
  videoUrl: string | null;
  mp3Url: string | null;
  thumbnailUrl: string | null;
  youtubeUrl: string | null;
}

interface OrderStatusClientProps {
  token: string;
  initialOrder: Omit<OrderRecord, "email" | "tokenHash">;
  media: OrderMedia | null;
}

export function OrderStatusClient({ token, initialOrder, media }: OrderStatusClientProps) {
  const [order, setOrder] = useState(initialOrder);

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
        if (data.fulfillmentStatus === "completed") {
          // Reload so the server renders fresh download links and the thumbnail.
          window.location.reload();
          return;
        }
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

      </div>

      {order.paymentStatus === "paid" && order.fulfillmentStatus !== "completed" && (
        <p className="flex items-start gap-2.5 rounded-xl border border-[#d8b06a]/40 bg-[#122a45]/60 px-4 py-3 text-sm text-white/90">
          <SparklesIcon className="h-5 w-5 shrink-0 text-[#ffe0a2]" />
          <span>
            Dziękujemy! Płatność przyjęta — tworzymy Twoją piosenkę. Nie musisz nic więcej robić: gdy
            teledysk będzie gotowy, wyślemy link na Twój adres e-mail. Ta strona odświeża się sama.
          </span>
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

      {order.fulfillmentStatus === "completed" && media && (
        <section className="rounded-2xl border border-[#d8b06a]/50 bg-[#0b1b2b] p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#d8b06a] font-bold">Twoja piosenka jest gotowa 🎉</p>
            {order.lyricsResult?.title && (
              <h2 className="text-xl font-extrabold text-[#ffe0a2] flex items-center gap-2 mt-1">
                <MusicalNoteIcon className="h-5 w-5" />
                <span>{order.lyricsResult.title}</span>
              </h2>
            )}
          </div>

          {media.previewUrl && (
            <section id="odsluch" aria-labelledby="odsluch-title" className="space-y-2 scroll-mt-4">
              <h3 id="odsluch-title" className="font-bold">Posłuchaj fragmentu piosenki (30 sekund)</h3>
              <audio controls preload="none" aria-labelledby="odsluch-title" className="w-full" src={media.previewUrl} />
            </section>
          )}

          {media.thumbnailUrl && (
            <a
              href={media.youtubeUrl ?? media.videoUrl ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="group relative block overflow-hidden rounded-xl border-2 border-[#d8b06a]/70"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL */}
              <img src={media.thumbnailUrl} alt={`Teledysk dla: ${order.recipientName}`} className="w-full aspect-video object-cover" />
              <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/10 transition-colors">
                <span className="grid place-items-center h-16 w-16 rounded-full bg-gradient-to-b from-[#ffe0a2] via-[#e8b465] to-[#bc792d] text-[#111b25] shadow-xl">
                  <PlayIcon className="h-8 w-8 translate-x-0.5" />
                </span>
              </span>
            </a>
          )}

          <div className="grid gap-2.5 sm:grid-cols-3">
            {media.youtubeUrl && (
              <a href={media.youtubeUrl} target="_blank" rel="noreferrer" className="btn-gold justify-center px-4 py-2.5 text-sm">
                <PlayIcon className="h-4 w-4" />
                <span>Obejrzyj na YouTube</span>
              </a>
            )}
            {media.videoUrl && (
              <a href={media.videoUrl} className="flex items-center justify-center gap-2 rounded-full border border-[#d8b06a]/60 px-4 py-2.5 text-sm font-bold text-[#ffe0a2] hover:bg-[#d8b06a]/10 transition-colors">
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span>Pobierz teledysk (MP4)</span>
              </a>
            )}
            {media.mp3Url && (
              <a href={media.mp3Url} className="flex items-center justify-center gap-2 rounded-full border border-[#d8b06a]/60 px-4 py-2.5 text-sm font-bold text-[#ffe0a2] hover:bg-[#d8b06a]/10 transition-colors">
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span>Pobierz piosenkę (MP3)</span>
              </a>
            )}
          </div>
          <p className="text-xs text-white/60">
            Pliki są dostępne do pobrania przez co najmniej 10 dni — zapisz je na swoim urządzeniu.
          </p>
        </section>
      )}

      {order.fulfillmentStatus === "failed" && (
        <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-3 text-sm text-red-100">
          Coś poszło nie tak przy tworzeniu piosenki. Już się tym zajmujemy — dostaniesz od nas wiadomość
          e-mail. W razie pytań napisz na spiewam@stolatci.pl.
        </p>
      )}
    </div>
  );
}
