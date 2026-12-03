"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRightIcon, MusicalNoteIcon, PlayIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { formatPricePln } from "@/lib/config";

/** "Zobacz, jak to działa": a 1-minute 9:16 film of an order, played in a modal. */
export function ExplainerVideo({ quote }: { quote?: string }) {
  const [open, setOpen] = useState(false);
  const [ended, setEnded] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open]);

  const show = () => { setEnded(false); setOpen(true); };
  const order = () => { setOpen(false); document.getElementById("zamow")?.scrollIntoView({ behavior: "smooth" }); };
  const again = () => { setEnded(false); if (video.current) { video.current.currentTime = 0; void video.current.play(); } };

  return <>
    <button type="button" className="explainer-link" onClick={show}>
      <span className="explainer-thumb"><Image src="/video/jak-to-dziala.jpg" alt="" width={64} height={114} /><span className="explainer-play"><PlayIcon /></span></span>
      <span className="explainer-text"><b>Zobacz, jak to działa</b><span>Całe zamówienie i gotowy teledysk w parę minut</span></span>
      {quote && <span className="explainer-quote"><span className="stars" aria-label="5 na 5 gwiazdek">★★★★★</span><q>{quote}</q></span>}
    </button>
    {open && <div className="explainer-modal" role="dialog" aria-modal="true" aria-label="Film: jak zamówić piosenkę" onClick={() => setOpen(false)}>
      <div className="explainer-frame" onClick={(e) => e.stopPropagation()}>
        <video ref={video} src="/video/jak-to-dziala.mp4" poster="/video/jak-to-dziala.jpg" autoPlay controls playsInline preload="auto" onEnded={() => setEnded(true)} onPlay={() => setEnded(false)} />
        {ended && <div className="explainer-end">
          <button type="button" className="wine-button" onClick={order}><MusicalNoteIcon /> Stwórz piosenkę za {formatPricePln()} <ArrowRightIcon /></button>
          <button type="button" className="explainer-again" onClick={again}>Obejrzyj jeszcze raz</button>
        </div>}
        <button type="button" className="explainer-close" aria-label="Zamknij film" onClick={() => setOpen(false)}><XMarkIcon /></button>
      </div>
    </div>}
  </>;
}
