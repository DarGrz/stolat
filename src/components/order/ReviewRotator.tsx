"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { REVIEWS } from "@/lib/reviews";

const EVERY_MS = 5000;

/**
 * What other customers said, as a slider that moves on by itself (the dots pick one): its own
 * card under the order, to read while the song is recorded.
 */
export function ReviewRotator({ className = "" }: { className?: string }) {
  const [shown, setShown] = useState(0);

  // Restarts after a dot is clicked, so a picked review stays its full time.
  useEffect(() => {
    const tick = setInterval(() => setShown((i) => (i + 1) % REVIEWS.length), EVERY_MS);
    return () => clearInterval(tick);
  }, [shown]);

  return (
    <section aria-label="Opinie klientów"
      className={`rounded-[22px] border border-[#e8d4c6] bg-gradient-to-br from-[#fffaf5] to-[#f8eee5] px-4 py-5 shadow-[0_9px_24px_#69351624] sm:p-8 ${className}`}>
      <h2 className="text-center font-serif text-xl font-semibold text-[#66102a] sm:text-2xl">Co mówią nasi klienci</h2>
      <div className="mt-3 overflow-hidden">
        <div className="flex transition-transform duration-700 ease-in-out" style={{ transform: `translateX(-${shown * 100}%)` }}>
          {REVIEWS.map(({ name, photo, caption, quote }, i) => (
            <figure key={name} aria-hidden={i !== shown} className="w-full shrink-0 px-1 text-center">
              <p className="text-sm tracking-widest text-[#c08a3e]" aria-label="5 na 5 gwiazdek">★★★★★</p>
              <blockquote className="mx-auto mt-1 max-w-xl font-serif text-[17px] italic leading-snug text-[#38282a] sm:text-lg">„{quote}”</blockquote>
              <figcaption className="mt-3 flex items-center justify-center gap-2 text-sm">
                <Image src={`/images/${photo}.webp`} alt="" width={32} height={32} className="rounded-full" />
                <span><b className="text-[#66102a]">{name}</b> <span className="text-[#6a5459]">· {caption}</span></span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-1.5">
        {REVIEWS.map((r, i) => (
          <button key={r.name} type="button" onClick={() => setShown(i)} aria-label={`Opinia ${i + 1}`}
            className={`h-2 rounded-full transition-all ${i === shown ? "w-5 bg-[#66102a]" : "w-2 bg-[#dfcfc6]"}`} />
        ))}
      </div>
    </section>
  );
}
