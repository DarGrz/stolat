"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The first 30 s of the customer's song as a 4:3 card: our gift picture, a big play button
 * and a bar to jump within the clip, instead of the browser's plain audio bar.
 */
/** `onListen`: the first play ("play"), then how far it got ("heard", every 5 s and on pause or end). */
export function PreviewPlayer({ src, title, labelledBy, onListen }: {
  src: string; title: string; labelledBy?: string; onListen?: (event: "play" | "heard", seconds?: number) => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(30);
  const listen = useRef(onListen);
  useEffect(() => { listen.current = onListen; });

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    let played = false;
    let reported = 0;
    const report = () => {
      const s = Math.floor(a.currentTime);
      if (s > reported) { reported = s; listen.current?.("heard", s); }
    };
    const onTime = () => {
      setTime(a.currentTime);
      if (a.currentTime - reported >= 5) report();
    };
    const onMeta = () => Number.isFinite(a.duration) && a.duration > 0 && setLength(a.duration);
    const onPlay = () => {
      setPlaying(true);
      if (!played) { played = true; listen.current?.("play"); }
    };
    const onStop = () => { setPlaying(false); report(); };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onStop);
    a.addEventListener("ended", onStop);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onStop);
      a.removeEventListener("ended", onStop);
    };
  }, []);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      if (a.ended) a.currentTime = 0;
      void a.play();
    } else a.pause();
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audio.current;
    if (!a) return;
    const box = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * length;
  };

  const done = Math.min(100, (time / length) * 100);

  return (
    <div className="relative mx-auto aspect-[4/3] w-full max-w-[560px] overflow-hidden rounded-[22px] bg-[#4a0d1f] shadow-[0_14px_34px_#5a14264d]" aria-labelledby={labelledBy}>
      <Image src="/images/gift-music.webp" alt="" fill sizes="(max-width: 600px) 100vw, 560px" className="object-cover" priority />
      <div className="absolute inset-0 bg-gradient-to-b from-[#2a0712]/10 via-[#2a0712]/25 to-[#2a0712]/90" />

      <button type="button" onClick={toggle} aria-label={playing ? "Pauza" : "Odtwórz początek piosenki"}
        className="absolute left-1/2 top-[45%] grid sm:top-[40%] h-16 w-16 sm:h-20 sm:w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#fffaf3]/95 text-[#66102a] shadow-[0_8px_24px_#00000059] transition hover:scale-105">
        {playing ? <PauseIcon className="h-8 w-8 sm:h-9 sm:w-9" /> : <PlayIcon className="ml-1 h-8 w-8 sm:h-9 sm:w-9" />}
        {!playing && time === 0 && <span className="absolute inset-0 animate-ping rounded-full bg-[#fffaf3]/40" aria-hidden="true" />}
      </button>

      <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 text-[#fffaf3] sm:space-y-3 sm:p-5">
        {/* On a phone the card is low: the heading above already names the song. */}
        <div className="hidden sm:block">
          <p className="text-xs font-bold uppercase tracking-wider text-[#e8c98b]">Początek Twojej piosenki</p>
          <p className="mt-0.5 font-serif text-xl font-semibold leading-tight sm:text-2xl">{title}</p>
        </div>
        <div className="group cursor-pointer py-1.5" onClick={seek} role="presentation">
          <div className="h-1.5 rounded-full bg-[#fffaf3]/30">
            <div className="relative h-full rounded-full bg-[#e8c98b]" style={{ width: `${done}%` }}>
              <span className="absolute -right-1.5 -top-[3px] h-3 w-3 rounded-full bg-[#fffaf3] shadow" />
            </div>
          </div>
        </div>
        <div className="flex justify-between text-xs tabular-nums text-[#fffaf3]/80">
          <span>{clock(time)}</span><span>{clock(length)}</span>
        </div>
      </div>
      <audio ref={audio} src={src} preload="metadata" />
    </div>
  );
}
