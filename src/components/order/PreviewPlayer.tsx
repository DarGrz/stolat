"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The first 30 s of the customer's song as a 4:3 card: our gift picture, a big play button
 * and a bar to jump within the clip, instead of the browser's plain audio bar.
 * With `video` (our demo film, 16:9, silent for its first 30 s): the film plays in step with
 * the song, and when the song ends it goes on with its own ad part and sound.
 */
/** `onListen`: the first play ("play"), then how far it got ("heard", every 5 s and on pause or end). */
/** `autoPlay`: start at once (the customer switched to another version of the song). */
/** `card`: the customer's own card ("Karta ze zdjęcia", 16:9) instead of the demo film; it zooms in slowly while playing. */
export function PreviewPlayer({ src, video: demo, card, still, title, labelledBy, onListen, autoPlay }: {
  src: string; video?: { src: string; poster: string }; card?: string; /** The card stays still (no slow zoom). */ still?: boolean; title: string; labelledBy?: string; autoPlay?: boolean;
  onListen?: (event: "play" | "heard", seconds?: number) => void;
}) {
  const video = card ? undefined : demo;
  const wide = Boolean(video || card);
  const audio = useRef<HTMLAudioElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  /** The song has ended and the film goes on with its ad part. */
  const [afterSong, setAfterSong] = useState(false);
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
      const v = film.current;
      if (v && !a.paused && Math.abs(v.currentTime - a.currentTime) > 0.35) v.currentTime = a.currentTime;
      if (a.currentTime - reported >= 5) report();
    };
    const onMeta = () => Number.isFinite(a.duration) && a.duration > 0 && setLength(a.duration);
    const onPlay = () => {
      setPlaying(true);
      setAfterSong(false);
      if (!played) { played = true; listen.current?.("play"); }
    };
    const onStop = () => {
      report();
      // The film carries on alone after the song (its ad part has its own sound).
      if (a.ended && film.current && !film.current.paused && !film.current.ended) setAfterSong(true);
      else setPlaying(false);
    };
    const v = film.current;
    const onFilmEnd = () => { setPlaying(false); setAfterSong(false); };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onStop);
    a.addEventListener("ended", onStop);
    v?.addEventListener("ended", onFilmEnd);
    if (autoPlay) {
      if (v) { v.currentTime = 0; void v.play().catch(() => {}); }
      void a.play().catch(() => {});
    }
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onStop);
      a.removeEventListener("ended", onStop);
      v?.removeEventListener("ended", onFilmEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per player (a new version mounts a new one)
  }, []);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    const v = film.current;
    if (afterSong && v) {
      // The ad part after the song: pause or carry on the film alone.
      if (v.paused) { void v.play().catch(() => {}); setPlaying(true); }
      else { v.pause(); setPlaying(false); }
      return;
    }
    if (a.paused) {
      if (a.ended || (v && v.ended)) { a.currentTime = 0; if (v) v.currentTime = 0; }
      if (v) { v.currentTime = a.currentTime; void v.play().catch(() => {}); }
      void a.play();
    } else {
      a.pause();
      v?.pause();
    }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audio.current;
    if (!a) return;
    const box = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * length;
    if (film.current) film.current.currentTime = a.currentTime;
  };

  const done = Math.min(100, (time / length) * 100);

  return (
    <div className={`relative mx-auto ${wide ? "aspect-video" : "aspect-[4/3]"} w-full max-w-[560px] overflow-hidden rounded-[22px] bg-[#4a0d1f] shadow-[0_14px_34px_#5a14264d]`} aria-labelledby={labelledBy}>
      {card ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed, private storage URL
        <img src={card} alt={title} className={`absolute inset-0 h-full w-full object-cover ${still ? "" : `transition-transform duration-[30000ms] ease-linear ${playing ? "scale-110" : "scale-100"}`}`} />
      ) : video ? (
        <video ref={film} src={video.src} poster={video.poster} playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" aria-hidden="true" />
      ) : (
        <Image src="/images/gift-music.webp" alt="" fill sizes="(max-width: 600px) 100vw, 560px" className="object-cover" priority />
      )}
      {/* With the film the picture stays clear while it plays; only the controls get a shade. */}
      <div className={`pointer-events-none absolute inset-0 transition-opacity ${wide ? "bg-gradient-to-b from-transparent via-transparent to-[#2a0712]/80" : "bg-gradient-to-b from-[#2a0712]/10 via-[#2a0712]/25 to-[#2a0712]/90"} ${wide && playing ? "opacity-60" : ""}`} />

      <button type="button" onClick={toggle} aria-label={playing ? "Pauza" : "Odtwórz początek piosenki"}
        className={`absolute left-1/2 top-[45%] grid sm:top-[40%] h-16 w-16 sm:h-20 sm:w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#fffaf3]/95 text-[#66102a] shadow-[0_8px_24px_#00000059] transition hover:scale-105 ${wide && playing ? "opacity-0 hover:opacity-100 focus:opacity-100" : ""}`}>
        {playing ? <PauseIcon className="h-8 w-8 sm:h-9 sm:w-9" /> : <PlayIcon className="ml-1 h-8 w-8 sm:h-9 sm:w-9" />}
        {!playing && time === 0 && <span className="absolute inset-0 animate-ping rounded-full bg-[#fffaf3]/40" aria-hidden="true" />}
      </button>

      <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 text-[#fffaf3] sm:space-y-3 sm:p-5">
        {/* On a phone the card is low: the heading above already names the song. */}
        <div className={wide ? "hidden" : "hidden sm:block"}>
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
