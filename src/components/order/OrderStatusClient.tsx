"use client";

import React, { useEffect, useState } from "react";
import { SparklesIcon, MusicalNoteIcon, CheckCircleIcon, PlayIcon, ArrowDownTrayIcon, ClockIcon } from "@heroicons/react/24/solid";
import type { OrderRecord } from "@/types/order";

const STAGES = [
  { key: "awaiting_payment", label: "Oczekiwanie na potwierdzenie płatności" },
  { key: "queued", label: "Zamówienie w kolejce do realizacji" },
  { key: "generating_lyrics", label: "Tworzenie spersonalizowanego tekstu piosenki" },
  { key: "generating_assets", label: "Nagrywanie muzyki i przygotowanie scen wideo" },
  { key: "rendering", label: "Profesjonalny montaż teledysku" },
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

export function pollOrderStatus(
  token: string,
  onStatus: (status: Pick<OrderRecord, "paymentStatus" | "fulfillmentStatus"> & { previewReady?: boolean; previewSkipped?: boolean; photoCardReady?: boolean }) => void,
  everyMs = 6000,
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const controller = new AbortController();

  async function poll() {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        console.error("[order-status] Status request failed:", res.status);
      } else {
        const data = (await res.json()) as Pick<OrderRecord, "paymentStatus" | "fulfillmentStatus"> & { previewReady?: boolean; previewSkipped?: boolean };
        if (!stopped) onStatus(data);
      }
    } catch {
      if (!stopped) console.error("[order-status] Status request or response failed");
    } finally {
      if (!stopped) timer = setTimeout(poll, everyMs);
    }
  }

  timer = setTimeout(poll, everyMs);
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller.abort();
  };
}

export function OrderStatusClient({ token, initialOrder, media }: OrderStatusClientProps) {
  const [order, setOrder] = useState(initialOrder);
  const [filmPlaying, setFilmPlaying] = useState(false);

  // Keep payment / fulfillment status fresh while the order is in progress.
  const isFinal = ["completed", "failed", "cancelled", "partially_completed"].includes(
    order.fulfillmentStatus
  );
  useEffect(() => {
    if (isFinal) return;
    return pollOrderStatus(token, (data) => {
      if (data.fulfillmentStatus === "completed") {
        window.location.reload();
        return;
      }
      setOrder((prev) =>
        prev.paymentStatus === data.paymentStatus && prev.fulfillmentStatus === data.fulfillmentStatus
          ? prev
          : { ...prev, paymentStatus: data.paymentStatus, fulfillmentStatus: data.fulfillmentStatus }
      );
    });
  }, [token, isFinal]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e8d4c6] bg-[#fffaf5] p-4 text-sm">
        <div className="space-y-1">
          <p>
            <span className="text-[#6a5459]">Status płatności:</span>{" "}
            <strong className="text-[#66102a]">{PAYMENT_LABELS[order.paymentStatus]}</strong>
          </p>
          <p>
            <span className="text-[#6a5459]">Publikacja:</span>{" "}
            <strong>
              {order.allowPublicDistribution
                ? "Publiczny teledysk na kanale StoLatCi.pl"
                : "Prywatna realizacja zamówienia"}
            </strong>
          </p>
        </div>

      </div>

      {order.paymentStatus === "paid" && !isFinal && (
        <div className="space-y-3 rounded-xl border border-[#e8d4c6] bg-[#f7e9dc] px-4 py-4 text-sm leading-relaxed">
          <p className="flex items-start gap-2.5">
            <SparklesIcon className="h-5 w-5 shrink-0 text-[#b66a19]" />
            <span>
              Dziękujemy! Płatność przyjęta, a Twoja piosenka powstaje. Gdy teledysk będzie gotowy,
              wyślemy link na Twój adres e-mail. Ta strona odświeża się sama.
            </span>
          </p>
          <p className="flex items-start gap-2.5">
            <ClockIcon className="h-5 w-5 shrink-0 text-[#b66a19]" />
            <span><strong>Przybliżony czas realizacji:</strong> zazwyczaj kilka minut. W przypadku problemów technicznych realizacja może potrwać do 48 godzin.</span>
          </p>
        </div>
      )}

      <div>
        <h2 className="mb-3 font-serif text-2xl font-semibold text-[#66102a]">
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
                    ? "border-[#b66a19] bg-[#f8eadd] text-[#66102a] font-bold"
                    : "border-[#e8d4c6] bg-[#fffaf5] text-[#6a5459]"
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
        <section className="space-y-5 rounded-2xl border border-[#e8d4c6] bg-[#fffaf5] p-5 sm:p-6">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#9a5922] font-bold">Twoja piosenka jest gotowa 🎉</p>
            {order.lyricsResult?.title && (
              <h2 className="mt-2 flex items-center gap-2 font-serif text-2xl font-semibold text-[#66102a]">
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

          {media.thumbnailUrl && !media.youtubeUrl && media.videoUrl ? (
            // A private film (not on YouTube): it plays right here; the MP4 link below downloads it.
            filmPlaying ? (
              <video src={media.videoUrl} poster={media.thumbnailUrl} controls autoPlay playsInline
                className="w-full aspect-video rounded-xl border border-[#e8d4c6] bg-black" aria-label={`Teledysk dla: ${order.recipientName}`} />
            ) : (
              <button type="button" onClick={() => setFilmPlaying(true)} aria-label="Odtwórz teledysk"
                className="group relative block w-full overflow-hidden rounded-xl border border-[#e8d4c6]">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL */}
                <img src={media.thumbnailUrl} alt={`Teledysk dla: ${order.recipientName}`} className="w-full aspect-video object-cover" />
                <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/10 transition-colors">
                  <span className="grid place-items-center h-16 w-16 rounded-full bg-[#74162d] text-white shadow-xl">
                    <PlayIcon className="h-8 w-8 translate-x-0.5" />
                  </span>
                </span>
              </button>
            )
          ) : media.thumbnailUrl && (
            <a
              href={media.youtubeUrl ?? media.videoUrl ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="group relative block overflow-hidden rounded-xl border border-[#e8d4c6]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL */}
              <img src={media.thumbnailUrl} alt={`Teledysk dla: ${order.recipientName}`} className="w-full aspect-video object-cover" />
              <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/10 transition-colors">
                <span className="grid place-items-center h-16 w-16 rounded-full bg-[#74162d] text-white shadow-xl">
                  <PlayIcon className="h-8 w-8 translate-x-0.5" />
                </span>
              </span>
            </a>
          )}

          <div className="grid gap-2.5 sm:grid-cols-3">
            {media.youtubeUrl && (
              <a href={media.youtubeUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#a53d50] via-[#74162d] to-[#510c21] px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">
                <PlayIcon className="h-4 w-4" />
                <span>Obejrzyj na YouTube</span>
              </a>
            )}
            {media.videoUrl && (
              <a href={media.videoUrl} className="flex items-center justify-center gap-2 rounded-full border border-[#c99978] px-4 py-2.5 text-sm font-bold text-[#66102a] transition-colors hover:bg-[#f7e9dc]">
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span>Pobierz teledysk (MP4)</span>
              </a>
            )}
            {media.mp3Url && (
              <a href={media.mp3Url} className="flex items-center justify-center gap-2 rounded-full border border-[#c99978] px-4 py-2.5 text-sm font-bold text-[#66102a] transition-colors hover:bg-[#f7e9dc]">
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span>Pobierz piosenkę (MP3)</span>
              </a>
            )}
          </div>
          <p className="text-xs text-[#6a5459]">
            Pliki są dostępne do pobrania przez co najmniej 10 dni — zapisz je na swoim urządzeniu.
          </p>
        </section>
      )}

      {order.fulfillmentStatus === "failed" && (
        <p className="rounded-xl border border-[#d9a1a1] bg-[#fff0ef] px-4 py-3 text-sm text-[#7b2030]">
          Coś poszło nie tak przy tworzeniu piosenki. Już się tym zajmujemy — dostaniesz od nas wiadomość
          e-mail. W razie pytań napisz na spiewam@stolatci.pl.
        </p>
      )}
    </div>
  );
}
