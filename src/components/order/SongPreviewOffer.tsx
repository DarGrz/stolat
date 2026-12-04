"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * An unpaid order: the first 30 seconds of the song (made before payment) and the button that
 * opens the payment again. While the song is still being made the page refreshes itself.
 */
export function SongPreviewOffer({ forWhom, previewUrl, preparing, payUrl, price }: {
  /** "dla Sławka" or "dla: Brajan". */
  forWhom: string;
  previewUrl: string | null;
  preparing: boolean;
  payUrl: string;
  price: string;
}) {
  const router = useRouter();
  const waiting = !previewUrl && preparing;

  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(t);
  }, [waiting, router]);

  if (!previewUrl && !preparing) return null;
  return (
    <section id="odsluch" aria-labelledby="odsluch-title" className="scroll-mt-4 space-y-4 rounded-2xl border border-[#e8d4c6] bg-[#fffaf5] p-5 sm:p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#9a5922]">Twoja piosenka już powstała 🎵</p>
        <h2 id="odsluch-title" className="mt-2 font-serif text-2xl font-semibold text-[#66102a]">
          Posłuchaj początku piosenki {forWhom}
        </h2>
      </div>
      {previewUrl ? (
        <audio controls preload="metadata" className="w-full" src={previewUrl} aria-labelledby="odsluch-title" />
      ) : (
        <p className="flex items-center gap-2 text-sm text-[#6a5459]">
          <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-[#b66a19]" aria-hidden />
          Piosenka jest właśnie nagrywana. Fragment pojawi się tutaj za 1–2 minuty (strona odświeży się sama).
        </p>
      )}
      <p className="text-sm leading-relaxed text-[#38282a]">
        To pierwsze 30 sekund. Po opłaceniu dostaniesz całą piosenkę z teledyskiem e-mailem, zwykle w kilka minut.
      </p>
      <a href={payUrl} className="inline-flex items-center justify-center rounded-full bg-[#66102a] px-7 py-3.5 text-base font-bold text-[#fffaf3] no-underline hover:bg-[#7d1734]">
        🎁 Zapłać i odbierz całą piosenkę · {price}
      </a>
    </section>
  );
}
