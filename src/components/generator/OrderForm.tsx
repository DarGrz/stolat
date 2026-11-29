"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import {
  GiftIcon,
  CalendarDaysIcon,
  StarIcon,
  MusicalNoteIcon,
  CheckCircleIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import { SparklesIcon } from "@heroicons/react/24/solid";
import { formatPricePln } from "@/lib/config";
import type { MusicStyle, OccasionType, RecipientType, SongMood } from "@/types/order";

export function OrderForm() {
  const router = useRouter();
  const [occasionType, setOccasionType] = useState<OccasionType>("urodziny");
  const [recipientType, setRecipientType] = useState<RecipientType | "">("");
  const [customOccasion, setCustomOccasion] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState("");
  const [age, setAge] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [musicStyle] = useState<MusicStyle>("biesiadna");
  const [mood, setMood] = useState<SongMood>("wesola");
  const [email, setEmail] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptImmediate, setAcceptImmediate] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasionType,
          recipientType: recipientType || undefined,
          customOccasion: occasionType === "custom" ? customOccasion : undefined,
          recipientName,
          senderName: senderName || undefined,
          age: age ? Number(age) : null,
          hobbies: hobbies || undefined,
          musicStyle,
          mood,
          email,
          wantsInvoice: false,
          acceptTerms,
          acceptImmediateDelivery: acceptImmediate,
          allowPublicDistribution: acceptTerms,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.error || "Sprawdź poprawność pól formularza.");
        setSubmitting(false);
        return;
      }

      if (data.checkoutUrl) {
        if (data.checkoutUrl.startsWith("/")) {
          router.push(data.checkoutUrl);
        } else {
          window.location.href = data.checkoutUrl;
        }
      }
    } catch {
      setErrorMessage("Wystąpił błąd połączenia. Spróbuj ponownie za chwilę.");
      setSubmitting(false);
    }
  }

  return (
    <form
      id="zamow"
      onSubmit={handleSubmit}
      className="bg-gradient-to-br from-[#fff9ec] to-[#f1e4d0] border border-[#fff4e4] text-[#101a2b] rounded-[26px] p-5 sm:p-7 shadow-[0_12px_28px_rgba(0,0,0,0.32)] grid gap-3.5 scroll-mt-24"
    >
      <div className="flex items-center gap-2.5">
        <GiftIcon className="h-7 w-7 text-[#bc792d] shrink-0" />
        <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#101a2b]">
          Zamów swoją piosenkę
        </h2>
      </div>

      <fieldset>
        <legend className="text-sm font-bold text-[#101a2b] mb-1.5">
          Wybierz okazję:
        </legend>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { value: "urodziny", label: "Urodziny", Icon: SparklesIcon },
              { value: "imieniny", label: "Imieniny", Icon: CalendarDaysIcon },
              { value: "custom", label: "Własna okazja", Icon: StarIcon },
            ] as const
          ).map(({ value, label, Icon }) => {
            const active = occasionType === value;
            return (
              <label key={value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="occasion"
                  value={value}
                  checked={active}
                  onChange={() => setOccasionType(value)}
                  className="sr-only"
                />
                <span
                  className={`flex flex-col items-center justify-center text-center rounded-xl px-1.5 py-2.5 min-h-[68px] text-[13px] sm:text-sm font-bold leading-tight transition-all ${
                    active
                      ? "bg-gradient-to-b from-[#173a58] to-[#081a2b] text-white border-2 border-[#d9af69] shadow-md"
                      : "bg-[#fff9ef] text-[#101a2b] border border-[#e5d8c3] hover:border-[#d9af69]"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 mb-1 ${
                      active ? "text-[#ffe0a2]" : "text-[#bc792d]"
                    }`}
                  />
                  {label}
                  {active && (
                    <CheckCircleIcon className="h-4 w-4 text-[#ffe0a2] absolute top-1.5 right-1.5" />
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-bold text-[#101a2b] mb-1.5">
          Dla kogo? *
        </legend>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              { value: "partnerka", label: "Żona / partnerka" },
              { value: "partner", label: "Mąż / partner" },
              { value: "mama", label: "Mama" },
              { value: "tata", label: "Tata" },
              { value: "babcia", label: "Babcia" },
              { value: "dziadek", label: "Dziadek" },
              { value: "przyjaciolka", label: "Przyjaciółka" },
              { value: "przyjaciel", label: "Przyjaciel" },
            ] as const
          ).map(({ value, label }, idx) => {
            const active = recipientType === value;
            return (
              <label key={value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="recipientType"
                  value={value}
                  required={idx === 0}
                  checked={active}
                  onChange={() => setRecipientType(value)}
                  className="sr-only peer"
                />
                <span
                  className={`flex items-center justify-center text-center rounded-lg px-1 py-2 min-h-[44px] text-[12px] sm:text-[13px] font-bold leading-tight transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-[#d8b06a] ${
                    active
                      ? "bg-gradient-to-b from-[#173a58] to-[#081a2b] text-white border-2 border-[#d9af69] shadow-md"
                      : "bg-[#fff9ef] text-[#101a2b] border border-[#e5d8c3] hover:border-[#d9af69]"
                  }`}
                >
                  {label}
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-[#4b5563]">
          Dopasujemy głos, styl muzyki i teledysk — np. dla żony śpiewa przystojny wokalista, dla męża piękna wokalistka.
        </p>
      </fieldset>

      {occasionType === "custom" && (
        <label className="block text-sm font-bold">
          Jaka to okazja? *
          <input
            type="text"
            required
            maxLength={100}
            value={customOccasion}
            onChange={(e) => setCustomOccasion(e.target.value)}
            placeholder="np. rocznica ślubu, Dzień Mamy, przejście na emeryturę"
            className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-[#fffdfa] px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#d8b06a]"
          />
        </label>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="sm:col-span-2 block text-sm font-bold">
          Imię solenizanta *
          <input
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={recipientName}
            onChange={(e) => setRecipientName(capitalizeName(e.target.value))}
            autoCapitalize="words"
            placeholder="np. Andrzej, Mama, Kasia"
            className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-[#fffdfa] px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#d8b06a]"
          />
          <span className="block mt-0.5 text-[11px] font-normal text-[#4b5563]">
            Sprawdź pisownię — piosenka powstaje automatycznie i nie wprowadzamy poprawek.
          </span>
        </label>

        <label className="block text-sm font-bold">
          Wiek
          <input
            type="number"
            min={1}
            max={120}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="np. 50"
            className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-[#fffdfa] px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#d8b06a]"
          />
        </label>
      </div>

      <label className="block text-sm font-bold">
        Hobby, zainteresowania, pasje (opcjonalnie)
        <input
          type="text"
          maxLength={200}
          value={hobbies}
          onChange={(e) => setHobbies(e.target.value)}
          placeholder="np. wędkarstwo, podróże, muzyka, ogród…"
          className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-[#fffdfa] px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#d8b06a]"
        />
      </label>

      <label className="block text-sm font-bold">
        Twój adres e-mail (do wysyłki piosenki) *
        <input
          type="email"
          required
          maxLength={160}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="twoj@email.pl"
          className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-[#fffdfa] px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#d8b06a]"
        />
      </label>

      <div className="border-t border-[#e5d8c3] pt-2">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8e5419] hover:text-[#101a2b] transition-colors"
        >
          <span>Opcje dodatkowe (charakter utworu, dedykacja)</span>
          <ChevronDownIcon
            className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
          />
        </button>

        {showAdvanced && (
          <div className="mt-3 grid gap-3 rounded-xl bg-[#fff9ef] p-3 border border-[#e5d8c3]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="block text-xs font-bold">
                Styl muzyczny
                <div className="mt-1 rounded-lg border border-[#cdbfa9] bg-[#f8f6f2] px-2.5 py-2 text-sm font-semibold text-[#0f2238]">
                  Dopasowany do odbiorcy
                </div>
              </div>

              <label className="block text-xs font-bold">
                Charakter utworu
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value as SongMood)}
                  className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-white px-2.5 py-2 text-sm font-normal"
                >
                  <option value="wesola">Wesoła</option>
                  <option value="zabawna">Zabawna</option>
                  <option value="wzruszajaca">Wzruszająca</option>
                  <option value="uroczysta">Uroczysta</option>
                </select>
              </label>
            </div>

            <label className="block text-xs font-bold">
              Dedykacja (opcjonalnie)
              <input
                type="text"
                maxLength={80}
                value={senderName}
                onChange={(e) => setSenderName(capitalizeFirst(e.target.value))}
                autoCapitalize="sentences"
                placeholder="np. Od kochającego męża, Od dzieci i wnuków, Od całej rodziny"
                className="mt-1 w-full rounded-lg border border-[#cdbfa9] bg-white px-2.5 py-2 text-sm font-normal"
              />
            </label>
          </div>
        )}
      </div>

      <div className="grid gap-2 text-xs text-[#2b3545]">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 rounded border-[#cdbfa9]"
          />
          <span>
            Akceptuję{" "}
            <Link href="/regulamin" className="underline font-semibold hover:text-[#8e5419]">
              regulamin
            </Link>{" "}
            i{" "}
            <Link
              href="/polityka-prywatnosci"
              className="underline font-semibold hover:text-[#8e5419]"
            >
              politykę prywatności
            </Link>
            . Teledysk trafi też na YouTube StoLatCi.pl — tylko z imieniem, bez nazwisk. *
          </span>
        </label>
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={acceptImmediate}
            onChange={(e) => setAcceptImmediate(e.target.checked)}
            className="mt-0.5 rounded border-[#cdbfa9]"
          />
          <span>
            Chcę, żeby realizacja ruszyła od razu po płatności, i wiem, że wtedy tracę prawo odstąpienia od umowy. *
          </span>
        </label>
      </div>

      <p className="text-[11px] leading-snug text-[#4b5563]">
        Gotowy teledysk otrzymasz w formie linku do YouTube oraz plików MP3 i MP4. Przy publicznej publikacji krótkie fragmenty piosenki mogą być dostępne również na Instagramie i Facebooku.
      </p>

      {errorMessage && (
        <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-gold w-full py-3.5 px-6 text-base sm:text-lg disabled:opacity-60"
      >
        <MusicalNoteIcon className="h-5 w-5" />
        <span>
          {submitting
            ? "Przekierowanie do płatności…"
            : `Stwórz piosenkę za ${formatPricePln()}`}
        </span>
      </button>
    </form>
  );
}
