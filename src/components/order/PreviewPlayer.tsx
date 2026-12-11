"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";
import { ArrowsPointingInIcon, ArrowsPointingOutIcon } from "@heroicons/react/24/outline";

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
export function PreviewPlayer({ src, video: demo, card, cardLoading, still, title, labelledBy, onListen, autoPlay }: {
  src: string; video?: { src: string; poster: string }; card?: string;
  /** The card is still being drawn: a skeleton of it until it comes (the song can play meanwhile). */
  cardLoading?: boolean; /** The card stays still (no slow zoom). */ still?: boolean; title: string; labelledBy?: string; autoPlay?: boolean;
  onListen?: (event: "play" | "heard", seconds?: number) => void;
}) {
  const video = card ? undefined : demo;
  const wide = Boolean(video || card || cardLoading);
  const audio = useRef<HTMLAudioElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  /** The song has ended and the film goes on with its ad part. */
  const [afterSong, setAfterSong] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(30);
  const listen = useRef(onListen);
  useEffect(() => { listen.current = onListen; });

  /** While it plays the controls fade out; a tap, a mouse move or the keyboard brings them back for a while. */
  const box = useRef<HTMLDivElement>(null);
  const [controls, setControls] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControls(false), 2500);
  }, []);
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);
  /** A mouse over the player: the controls show while it is there and go when it leaves. */
  const [hover, setHover] = useState(false);
  const shown = controls || hover || !playing;

  /**
   * Full screen: the player fills the window (works everywhere, iPhone too) and asks the browser for
   * its own full screen on top where it allows it; leaving the browser's one leaves both.
   */
  const [fakeFull, setFakeFull] = useState(false);
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setFakeFull(false); };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!fakeFull) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFakeFull(false); };
    document.addEventListener("keydown", onKey);
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); root.style.overflow = overflow; };
  }, [fakeFull]);
  const isFull = fakeFull;
  const toggleFull = () => {
    wake();
    if (fakeFull) {
      setFakeFull(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      return;
    }
    setFakeFull(true);
    void box.current?.requestFullscreen?.().catch(() => {});
  };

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
      wake();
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
      wake();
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
    <div ref={box} aria-labelledby={labelledBy}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") { setHover(true); setControls(false); } }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") { setHover(false); setControls(false); } }}
      onKeyDown={playing ? wake : undefined}
      // A tap on the picture while it plays (touch screens): the controls come back (or go, when shown).
      onClick={(e) => { if (playing && !hover && !(e.target as Element).closest("button, [role=presentation]")) { if (controls) setControls(false); else wake(); } }}
      className={`${isFull ? "flex items-center justify-center bg-black" : `relative mx-auto ${wide ? "aspect-video" : "aspect-[4/3]"} w-full max-w-[560px] overflow-hidden rounded-[22px] bg-[#4a0d1f] shadow-[0_14px_34px_#5a14264d]`} ${fakeFull ? "fixed inset-0 z-[1000]" : ""} ${playing && !shown ? "cursor-none" : ""}`}>
      <div className={isFull ? `relative ${wide ? "aspect-video" : "aspect-[4/3]"} max-h-full w-full max-w-[calc(100vh*16/9)] overflow-hidden` : "contents"}>
      {card ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed, private storage URL
        <img src={card} alt={title} className={`absolute inset-0 h-full w-full object-cover ${still ? "" : `transition-transform duration-[30000ms] ease-linear ${playing ? "scale-110" : "scale-100"}`}`} />
      ) : cardLoading ? (
        // The skeleton of the default card: the picture above, the creamy band with the lettering below.
        <div className="absolute inset-0 bg-[#fbf6ef]" aria-label="Rysujemy Twoją kartę do teledysku">
          <div className="absolute inset-x-0 top-0 h-[50%] animate-pulse bg-gradient-to-b from-[#ead9cc] to-[#f6ebe1]" />
          <div className="absolute inset-x-0 top-[55%] flex flex-col items-center gap-2 px-[18%]">
            <div className="h-[clamp(14px,6vw,30px)] w-full animate-pulse rounded-full bg-[#e3cfc4]" />
            <div className="h-[clamp(6px,2vw,11px)] w-1/2 animate-pulse rounded-full bg-[#ead9cc]" />
            <div className="h-[clamp(6px,2vw,11px)] w-1/3 animate-pulse rounded-full bg-[#ead9cc]" />
          </div>
        </div>
      ) : video ? (
        <video ref={film} src={video.src} poster={video.poster} playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" aria-hidden="true" />
      ) : (
        <Image src="/images/gift-music.webp" alt="" fill sizes="(max-width: 600px) 100vw, 560px" className="object-cover" priority />
      )}
      {/* With the film the picture stays clear while it plays; only the controls get a shade. */}
      <div className={`pointer-events-none absolute inset-0 transition-opacity ${wide ? "bg-gradient-to-b from-transparent via-transparent to-[#2a0712]/80" : "bg-gradient-to-b from-[#2a0712]/10 via-[#2a0712]/25 to-[#2a0712]/90"} ${wide && playing ? (shown ? "opacity-60" : "opacity-0") : ""}`} />

      <button type="button" onClick={toggle} aria-label={playing ? "Pauza" : "Odtwórz początek piosenki"}
        className={`absolute left-1/2 top-[45%] grid sm:top-[40%] h-16 w-16 sm:h-20 sm:w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#fffaf3]/95 text-[#66102a] shadow-[0_8px_24px_#00000059] transition hover:scale-105 ${playing && !shown ? "pointer-events-none opacity-0" : "opacity-100"}`}>
        {playing ? <PauseIcon className="h-8 w-8 sm:h-9 sm:w-9" /> : <PlayIcon className="ml-1 h-8 w-8 sm:h-9 sm:w-9" />}
        {!playing && time === 0 && <span className="absolute inset-0 animate-ping rounded-full bg-[#fffaf3]/40" aria-hidden="true" />}
      </button>

      <div className={`absolute inset-x-0 bottom-0 space-y-2 p-4 text-[#fffaf3] transition-opacity duration-300 sm:space-y-3 sm:p-5 ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}>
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
        <div className="flex items-center justify-between gap-3 text-xs tabular-nums text-[#fffaf3]/80">
          <span>{clock(time)}</span>
          <span className="flex items-center gap-3">
            {clock(length)}
            <button type="button" onClick={toggleFull} aria-label={isFull ? "Zamknij pełny ekran" : "Pełny ekran"}
              className="-m-2 grid place-items-center p-2 text-[#fffaf3] transition hover:scale-110">
              {isFull ? <ArrowsPointingInIcon className="h-5 w-5" /> : <ArrowsPointingOutIcon className="h-5 w-5" />}
            </button>
          </span>
        </div>
      </div>
      </div>
      <audio ref={audio} src={src} preload="metadata" />
    </div>
  );
}
