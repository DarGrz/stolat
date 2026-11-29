"use client";

import React from "react";
import Image from "next/image";
import { XMarkIcon, MusicalNoteIcon } from "@heroicons/react/24/solid";
import type { DemoSong } from "@/types/order";

interface VideoPreviewModalProps {
  song: DemoSong | null;
  onClose: () => void;
}

export function VideoPreviewModal({ song, onClose }: VideoPreviewModalProps) {
  if (!song) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#d8b06a] bg-[#0b1b2b] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 id="preview-modal-title" className="text-lg font-bold text-[#ffe0a2]">
              {song.title}
            </h2>
            <p className="text-xs text-white/70">{song.occasionLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij podgląd"
            className="rounded-full p-1.5 text-white/75 hover:bg-white/10 hover:text-white transition-colors"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black">
          {song.videoUrl ? (
            <video
              key={song.id}
              src={song.videoUrl}
              poster={song.image}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <Image
                src={song.image}
                alt={song.title}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 672px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-between p-5">
                <div className="inline-flex items-center gap-2 self-start rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-[#ffe0a2] border border-[#d8b06a]/40">
                  <MusicalNoteIcon className="h-3.5 w-3.5" />
                  <span>Podgląd demonstracyjny · {song.durationLabel}</span>
                </div>
                <div>
                  <p className="text-2xl font-extrabold italic text-[#ffe0a2] drop-shadow">
                    {song.title}
                  </p>
                  <p className="text-sm text-white/85 mt-1">{song.subtitle}</p>
                </div>
              </div>
            </>
          )}
        </div>

        {!song.videoUrl && song.audioUrl && (
          <div className="px-5 py-3 bg-[#0f2238] border-t border-white/10">
            <audio
              key={song.id}
              src={song.audioUrl}
              controls
              autoPlay
              preload="metadata"
              className="w-full h-10"
            />
          </div>
        )}

        <div className="p-5 max-h-60 overflow-y-auto bg-[#081725] border-t border-white/10">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#d8b06a] mb-2">
            Przykładowy fragment tekstu
          </h3>
          <div className="space-y-1 text-sm text-white/85 leading-relaxed">
            {song.lyricsPreview.map((line, idx) => (
              <p key={idx} className={line.startsWith("[") ? "font-bold text-[#ffe0a2] mt-2" : ""}>
                {line || "\u00A0"}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
