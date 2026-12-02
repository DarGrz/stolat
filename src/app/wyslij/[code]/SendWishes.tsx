"use client";

import { PlayIcon } from "@heroicons/react/24/solid";
import { ShareBox } from "@/components/order/ShareBox";

/** Older links from e-mails: sending the wishes (SMS, copy) with a link to the film. */
export function SendWishes({ message, watchUrl, title }: { message: string; watchUrl: string; title: string }) {
  return (
    <main className="min-h-screen bg-[#fcf6f0] px-5 pb-14 pt-8 text-[#38282a]">
      <div className="mx-auto max-w-md">
        <p className="text-center text-sm font-extrabold tracking-wide text-[#b66a19]">StoLatCi.pl</p>
        <h1 className="mb-6 mt-3 text-center font-serif text-[2rem] font-semibold leading-tight text-[#66102a]">
          Wyślij życzenia z&nbsp;teledyskiem
        </h1>
        <ShareBox message={message} />
        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#66102a] px-6 py-4 text-[17px] font-bold text-[#66102a]"
        >
          <PlayIcon className="h-6 w-6" /> Obejrzyj teledysk „{title}”
        </a>
      </div>
    </main>
  );
}
