"use client";

import { useState, useSyncExternalStore } from "react";
import { ChatBubbleLeftRightIcon, CheckCircleIcon, DocumentDuplicateIcon, PlayIcon } from "@heroicons/react/24/solid";

const noSubscribe = () => () => {};

/** On a phone: a link that opens the SMS app with the text filled in (null on a computer). */
function smsLink(body: string): string | null {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios && !/Android/i.test(ua)) return null;
  return `sms:${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}

/** Copies text, also in older browsers without the Clipboard API. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/**
 * For the buyer (often an older person): one big "copy" button, the exact text that is copied
 * shown in a frame, and three plain steps for pasting it into an SMS, a messenger or an e-mail.
 */
export function SendWishes({ message, watchUrl, title }: { message: string; watchUrl: string; title: string }) {
  // The device is only known in the browser (null while rendering on the server).
  const sms = useSyncExternalStore(noSubscribe, () => smsLink(message), () => null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  const copy = async () => {
    const ok = await copyText(message);
    setCopied(ok);
    setFailed(!ok);
  };

  return (
    <main className="min-h-screen bg-[#fcf6f0] px-5 pb-14 pt-8 text-[#38282a]">
      <div className="mx-auto max-w-md">
        <p className="text-center text-sm font-extrabold tracking-wide text-[#b66a19]">StoLatCi.pl</p>
        <h1 className="mt-3 text-center font-serif text-[2rem] font-semibold leading-tight text-[#66102a]">
          Wyślij życzenia z&nbsp;teledyskiem
        </h1>

        <ol className="mt-6 space-y-3 text-[18px] leading-snug">
          <li className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#66102a] font-bold text-white">1</span><span>Naciśnij duży przycisk <b>„Kopiuj życzenia”</b>.</span></li>
          <li className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#66102a] font-bold text-white">2</span><span>Otwórz <b>SMS</b>, <b>Messengera</b>, <b>WhatsAppa</b> albo <b>e-mail</b> i wybierz, do kogo wysyłasz.</span></li>
          <li className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#66102a] font-bold text-white">3</span><span>Przytrzymaj palec w polu wiadomości, wybierz <b>„Wklej”</b>, a potem <b>„Wyślij”</b>.</span></li>
        </ol>

        <p className="mt-7 text-[15px] font-bold text-[#66102a]">To zostanie skopiowane:</p>
        <div className="mt-2 whitespace-pre-line break-words rounded-2xl border-2 border-dashed border-[#d4a65a] bg-white p-4 text-[17px] leading-relaxed">
          {message}
        </div>

        {sms && (
          <a
            href={sms}
            className="mt-5 flex w-full items-center justify-center gap-3 rounded-full bg-gradient-to-b from-[#a53d50] to-[#601028] px-6 py-5 text-[20px] font-extrabold text-white shadow-lg active:translate-y-px"
          >
            <ChatBubbleLeftRightIcon className="h-7 w-7" /> Wyślij SMS-em
          </a>
        )}
        {sms && <p className="mt-2 text-center text-[15px] text-[#6a5459]">Otworzy się SMS z gotowymi życzeniami — wybierz odbiorcę i wyślij.</p>}

        <button
          type="button"
          onClick={copy}
          className={sms
            ? "mt-4 flex w-full items-center justify-center gap-3 rounded-full border-2 border-[#66102a] bg-white px-6 py-4 text-[18px] font-extrabold text-[#66102a] active:translate-y-px"
            : "mt-5 flex w-full items-center justify-center gap-3 rounded-full bg-gradient-to-b from-[#a53d50] to-[#601028] px-6 py-5 text-[20px] font-extrabold text-white shadow-lg active:translate-y-px"}
        >
          {copied ? <CheckCircleIcon className="h-7 w-7" /> : <DocumentDuplicateIcon className="h-7 w-7" />}
          {copied ? "Skopiowane!" : "Kopiuj życzenia"}
        </button>

        {copied && (
          <p role="status" className="mt-4 rounded-2xl bg-[#e3f3e6] p-4 text-center text-[17px] font-semibold leading-snug text-[#1f6b34]">
            ✅ Skopiowane! Teraz otwórz SMS lub komunikator, przytrzymaj palec w polu wiadomości i wybierz „Wklej”.
          </p>
        )}
        {failed && (
          <p role="alert" className="mt-4 rounded-2xl bg-[#fdeaea] p-4 text-center text-[16px] leading-snug text-[#8a1f1f]">
            Nie udało się skopiować automatycznie. Przytrzymaj palec na tekście w ramce, zaznacz go i wybierz „Kopiuj”.
          </p>
        )}

        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#66102a] px-6 py-4 text-[17px] font-bold text-[#66102a]"
        >
          <PlayIcon className="h-6 w-6" /> Obejrzyj teledysk „{title}”
        </a>
      </div>
    </main>
  );
}
