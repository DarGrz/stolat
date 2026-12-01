"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChatBubbleLeftRightIcon, CheckIcon, DocumentDuplicateIcon, PlayIcon } from "@heroicons/react/24/solid";

const noSubscribe = () => () => {};

function smsLink(body: string): string | null {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios && !/Android/i.test(ua)) return null;
  return `sms:${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" />
    </svg>
  );
}

export function SendWishes({
  message,
  whatsapp,
  film,
}: {
  message: string;
  whatsapp: string;
  film: { url: string; title: string; posterUrl: string | null };
}) {
  // The device is only known in the browser (null while rendering on the server).
  const sms = useSyncExternalStore(noSubscribe, () => smsLink(message), () => null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // On a phone go straight to the SMS app; the page stays as a fallback.
    if (sms) window.location.href = sms;
  }, [sms]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  // The wishes without the link line: the link is shown as a preview card instead.
  const text = message.split("\n").filter((l) => l !== film.url);
  const host = film.url.replace(/^https?:\/\//, "").split("/")[0];
  const row = "flex w-full items-center justify-center gap-3 rounded-full px-6 py-4 text-base font-extrabold transition active:translate-y-px";

  return (
    <main className="bg-navy-bokeh min-h-screen px-5 pb-12 pt-10">
      <div className="mx-auto max-w-md">
        <p className="text-center text-sm font-extrabold tracking-wide text-[var(--gold-light)]">StoLatCi.pl</p>
        <h1 className="mt-4 text-center font-serif text-[2rem] leading-tight text-white">Wyślij życzenia z&nbsp;piosenką</h1>
        <p className="mx-auto mt-3 max-w-xs text-center text-[15px] leading-relaxed text-white/70">
          {sms ? "Wiadomość jest gotowa — wybierz odbiorcę i kliknij „Wyślij”." : "Wyślij przez WhatsApp albo skopiuj i wklej, gdzie chcesz."}
        </p>

        {/* Preview of the message as it will arrive */}
        <div className="mt-8 rounded-[28px] border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-sm">
          <div className="ml-auto max-w-[92%] overflow-hidden rounded-3xl rounded-br-md bg-[#fbf6ed] text-[#101a2b] shadow-lg">
            <a href={film.url} target="_blank" rel="noopener noreferrer" className="group block">
              <div className="relative aspect-video bg-[#091829]">
                {film.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage URL, no optimisation needed
                  <img src={film.posterUrl} alt="" className="h-full w-full object-cover" />
                ) : null}
                <span className="absolute inset-0 flex items-center justify-center bg-black/15 transition group-hover:bg-black/5">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 shadow-lg">
                    <PlayIcon className="ml-1 h-7 w-7 text-[#66102a]" />
                  </span>
                </span>
              </div>
              <div className="border-b border-[#e8d4c6] bg-[#f2e6d5] px-4 py-2.5">
                <p className="truncate text-sm font-extrabold text-[#66102a]">{film.title}</p>
                <p className="text-xs text-[#6b5a50]">{host}</p>
              </div>
            </a>
            <div className="space-y-1 px-4 py-3 text-[15px] leading-snug">
              {text.map((line, i) => (
                <p key={i} className={line.startsWith("–") ? "pt-1 text-[#6b5a50]" : undefined}>{line}</p>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-8 space-y-3">
          {sms ? (
            <a href={sms} className={`btn-gold ${row}`}>
              <ChatBubbleLeftRightIcon className="h-6 w-6" />
              Otwórz SMS
            </a>
          ) : null}
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className={`${row} bg-[#25d366] text-[#073b1e] shadow-lg hover:brightness-105`}
          >
            <WhatsAppIcon className="h-6 w-6" />
            Wyślij przez WhatsApp
          </a>
          <button type="button" onClick={copy} className={`${row} border border-[var(--gold)]/60 text-[var(--gold-light)] hover:bg-white/5`}>
            {copied ? <CheckIcon className="h-5 w-5" /> : <DocumentDuplicateIcon className="h-5 w-5" />}
            {copied ? "Skopiowano" : "Kopiuj tekst"}
          </button>
        </div>

        <p className="mt-8 text-center text-xs leading-relaxed text-white/45">
          Odbiorcę wybierasz w swoim telefonie — nie zapisujemy żadnych numerów.
        </p>
      </div>
    </main>
  );
}
