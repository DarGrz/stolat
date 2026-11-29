"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckIcon,
  MusicalNoteIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  PlayIcon,
  PencilSquareIcon,
  FilmIcon,
  HeartIcon,
  GiftIcon,
  UsersIcon,
  StarIcon,
  BoltIcon,
  UserMinusIcon,
  SpeakerWaveIcon,
  ArrowsPointingOutIcon,
} from "@heroicons/react/24/solid";
import { Header } from "@/components/marketing/Header";
import { Footer } from "@/components/marketing/Footer";
import { HeroBalloons } from "@/components/marketing/HeroBalloons";
import { OrderForm } from "@/components/generator/OrderForm";
import { VideoPreviewModal } from "@/components/marketing/VideoPreviewModal";
import { AUDIENCE_CARDS, DEMO_SONGS, FAQ_ITEMS } from "@/lib/demo-data";
import { formatPricePln } from "@/lib/config";
import type { DemoSong } from "@/types/order";

export function LandingPage() {
  const [activeDemo, setActiveDemo] = useState<DemoSong | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const heroDemo = DEMO_SONGS[0];

  const visibleDemos = [
    DEMO_SONGS[carouselIndex % DEMO_SONGS.length],
    DEMO_SONGS[(carouselIndex + 1) % DEMO_SONGS.length],
    DEMO_SONGS[(carouselIndex + 2) % DEMO_SONGS.length],
  ];

  const handlePrevDemo = () => {
    setCarouselIndex((prev) => (prev - 1 + DEMO_SONGS.length) % DEMO_SONGS.length);
  };

  const handleNextDemo = () => {
    setCarouselIndex((prev) => (prev + 1) % DEMO_SONGS.length);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip">
      <Header />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative w-full bg-[#081725] overflow-hidden pt-5 sm:pt-8">
          <div className="hidden lg:block pointer-events-none select-none absolute bottom-0 left-1/2 -translate-x-1/2 max-w-7xl w-[92%] z-0">
            <Image
              src="/images/hero-bg.webp"
              alt=""
              width={1920}
              height={1080}
              priority
              aria-hidden="true"
              className="w-full h-auto block"
              sizes="75vw"
            />
            <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#081725] to-transparent" />
            <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#081725] to-transparent" />
            <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#081725] to-transparent" />
          </div>
          <HeroBalloons />

          <div className="relative z-10 max-w-7xl w-[92%] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-10 items-start">
            {/* Left column */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="pt-1 lg:pt-4 pb-0 lg:pb-64 text-center lg:text-left"
            >
              <div className="relative z-20">
                <h1 className="text-4xl sm:text-5xl xl:text-[56px] font-extrabold leading-[1.06] tracking-tight text-white mb-4 sm:mb-5">
                  Zwykłe życzenia przemijają.
                  <br />
                  <em className="not-italic bg-gradient-to-b from-[#ffe5a8] to-[#e6b86a] bg-clip-text text-transparent font-extrabold">
                    Ta piosenka zostaje.
                  </em>
                </h1>

                <p className="text-base sm:text-xl text-white/90 max-w-xl mx-auto lg:mx-0 mb-4 sm:mb-5 leading-relaxed">
                  Zamiast kolejnego bukietu podaruj piosenkę. Wyjątkowy prezent za jedyne 29 zł spersonalizowany utwór z teledyskiem na urodziny, imieniny lub każdą ważną okazję.
                </p>

                <ul className="inline-flex flex-col items-start gap-2 text-sm sm:text-base text-white/95 mb-5 sm:mb-6">
                  {[
                    "Mniej niż koszt bukietu kwiatów. Znacznie więcej emocji.",
                    "29 zł za wspomnienie, które pozostanie na lata.",
                    "Spersonalizowany tekst, wokal i klimatyczny teledysk",
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-3">
                      <span className="grid place-items-center h-6 w-6 rounded-full border border-[#f3ca78] text-[#f3ca78] shrink-0">
                        <CheckIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-col items-center lg:items-start gap-2">
                  <Link
                    href="#zamow"
                    className="btn-gold px-6 py-3.5 text-base sm:text-xl w-full sm:w-auto"
                  >
                    <MusicalNoteIcon className="h-5 w-5" />
                    <span>Stwórz piosenkę za {formatPricePln()}</span>
                    <ChevronRightIcon className="h-5 w-5" />
                  </Link>
                  <p className="text-xs sm:text-sm text-[#e8c98b]/90 font-medium">
                    Wyjątkowy prezent za jedyne 29 zł · Bez rejestracji · Teledysk + MP3
                  </p>
                  <figure className="relative z-10 mt-3 max-w-md rounded-xl border border-[#d8b06a]/40 bg-[#081725]/85 px-4 py-3 text-center backdrop-blur-sm lg:rounded-none lg:border-0 lg:border-l-2 lg:border-[#d8b06a]/70 lg:bg-transparent lg:px-0 lg:py-0 lg:pl-3.5 lg:text-left lg:backdrop-blur-none">
                    <div className="text-[#f3ca78] text-sm tracking-[0.15em]" aria-label="Ocena 5 na 5">
                      ★★★★★
                    </div>
                    <blockquote className="mt-1 text-sm italic leading-snug text-white/90">
                      „Świetny pomysł na prezent! Piosenka była piękna, a tata naprawdę się wzruszył. Polecam każdemu, kto szuka czegoś wyjątkowego.”
                    </blockquote>
                    <figcaption className="mt-1 text-xs font-semibold text-[#e8c98b]">— Ania</figcaption>
                  </figure>
                </div>
              </div>

              {/* Full-width mobile celebration graphic tucked behind CTA */}
              <div className="lg:hidden relative z-0 -mt-36 sm:-mt-44 left-1/2 -translate-x-1/2 w-[100vw] aspect-[16/9] overflow-hidden">
                <Image
                  src="/images/hero-celebration.jpg"
                  alt="Tort urodzinowy ze świeczkami, prezent i kieliszki szampana"
                  fill
                  priority
                  className="object-cover object-bottom"
                  sizes="100vw"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#081725] via-[#081725]/25 to-transparent" />
              </div>
            </motion.div>

            {/* Right column */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="pb-7 flex flex-col gap-4"
            >
              <OrderForm />

              <div className="flex items-center gap-3 w-full sm:w-[92%] mx-auto">
                <button
                  type="button"
                  onClick={() => setActiveDemo(heroDemo)}
                  className="group relative flex-1 overflow-hidden rounded-2xl border-[3px] border-[#f8e8d1] bg-[#0a1827] shadow-xl text-left"
                >
                  <div className="relative aspect-video w-full">
                    <Image
                      src="/images/hero-video.jpg"
                      alt="Sto lat, Andrzeju! – przykładowa miniatura teledysku"
                      fill
                      className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      sizes="(max-width: 1024px) 100vw, 440px"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent flex flex-col justify-between p-3.5">
                      <p className="text-center text-xl sm:text-2xl font-extrabold italic text-[#ffe0a2] drop-shadow-md mt-0.5">
                        Sto Lat, Andrzeju!
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-white/90 font-medium">
                        <span>▶ 0:00 / 2:56</span>
                        <span className="inline-flex items-center gap-1.5">
                          <SpeakerWaveIcon className="h-3.5 w-3.5" />
                          <ArrowsPointingOutIcon className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center h-12 w-12 rounded-full border-2 border-white bg-black/55 text-white group-hover:scale-110 transition-transform">
                      <PlayIcon className="h-5 w-5 ml-0.5" />
                    </span>
                  </div>
                </button>

                <div className="hidden sm:flex flex-col items-center text-center text-[#ffe0a2] w-28 shrink-0">
                  <p className="text-xs font-bold italic leading-snug">
                    Zobacz przykładowy teledysk!
                  </p>
                  <svg
                    viewBox="0 0 48 36"
                    className="w-10 h-8 mt-1 text-[#ffe0a2]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M38 4C34 18 22 24 8 24M8 24L15 18M8 24L14 31"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* JAK TO DZIAŁA */}
        <section id="jak" className="bg-cream-section py-10 sm:py-12 scroll-mt-20">
          <div className="max-w-7xl w-[92%] mx-auto">
            <h2 className="section-heading text-2xl sm:text-4xl font-extrabold text-[#101a2b]">
              Jak to działa?
            </h2>
            <p className="text-center text-base text-[#2b3545] mt-2 mb-8">
              To proste! W kilku krokach stworzysz wyjątkowy prezent, który zostanie w pamięci na długo.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-5 md:gap-4">
              <article className="flex items-center gap-4">
                <span className="medal-badge h-[72px] w-[72px] shrink-0">
                  <PencilSquareIcon className="h-8 w-8" />
                </span>
                <div>
                  <h3 className="text-lg font-extrabold text-[#101a2b]">1. Podaj szczegóły</h3>
                  <p className="text-sm text-[#2b3545] mt-0.5">
                    Wybierz okazję i wpisz najważniejsze informacje o solenizancie.
                  </p>
                </div>
              </article>

              <ChevronRightIcon className="hidden md:block h-6 w-6 text-[#c08a3a]/70" />

              <article className="flex items-center gap-4">
                <span className="medal-badge h-[72px] w-[72px] shrink-0">
                  <MusicalNoteIcon className="h-8 w-8" />
                </span>
                <div>
                  <h3 className="text-lg font-extrabold text-[#101a2b]">2. Tworzymy piosenkę</h3>
                  <p className="text-sm text-[#2b3545] mt-0.5">
                    Przygotowujemy spersonalizowany utwór i animowany teledysk.
                  </p>
                </div>
              </article>

              <ChevronRightIcon className="hidden md:block h-6 w-6 text-[#c08a3a]/70" />

              <article className="flex items-center gap-4">
                <span className="medal-badge h-[72px] w-[72px] shrink-0">
                  <FilmIcon className="h-8 w-8" />
                </span>
                <div>
                  <h3 className="text-lg font-extrabold text-[#101a2b]">3. Odbierz i podaruj</h3>
                  <p className="text-sm text-[#2b3545] mt-0.5">
                    Otrzymujesz gotowy plik MP3 i MP4 do pobrania i udostępnienia.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* DLA KOGO TWORZYMY PIOSENKI (5 KART) */}
        <section id="dla-kogo" className="bg-navy-bokeh py-10 sm:py-12 scroll-mt-20">
          <div className="max-w-7xl w-[92%] mx-auto">
            <h2 className="section-heading text-2xl sm:text-4xl font-extrabold text-white">
              Dla kogo tworzymy piosenki?
            </h2>
            <p className="text-center text-base text-white/85 mt-2 mb-8">
              Na każdą ważną okazję i dla bliskich, którzy zasługują na coś wyjątkowego.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {AUDIENCE_CARDS.map((card) => (
                <article
                  key={card.title}
                  className="overflow-hidden rounded-2xl bg-gradient-to-b from-[#fff9ed] to-[#efe0c8] text-[#101a2b] border border-[#e9cf9c] text-center shadow-lg flex flex-col"
                >
                  <div className="relative aspect-[16/10] w-full">
                    <Image
                      src={card.image}
                      alt={card.alt}
                      fill
                      className="object-cover"
                      sizes="(max-width: 640px) 50vw, 20vw"
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-center">
                    <h3 className="text-base font-extrabold inline-flex items-center justify-center gap-1.5">
                      {card.icon === "heart" && <HeartIcon className="h-4 w-4 text-[#bc792d]" />}
                      {card.icon === "gift" && <GiftIcon className="h-4 w-4 text-[#bc792d]" />}
                      {card.icon === "users" && <UsersIcon className="h-4 w-4 text-[#bc792d]" />}
                      {card.icon === "star" && <StarIcon className="h-4 w-4 text-[#bc792d]" />}
                      <span>{card.title}</span>
                    </h3>
                    <p className="text-xs text-[#2b3545] mt-1 leading-snug">{card.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* PRZYKŁADOWE PIOSENKI I TELEDYSKI (KARUZELA) */}
        <section id="przyklady" className="bg-cream-section py-10 sm:py-12 scroll-mt-20">
          <div className="max-w-7xl w-[92%] mx-auto">
            <h2 className="section-heading text-2xl sm:text-4xl font-extrabold text-[#101a2b]">
              Przykładowe piosenki i teledyski
            </h2>
            <p className="text-center text-base text-[#2b3545] mt-2 mb-8">
              Zamiast kolejnego bukietu podaruj piosenkę — posłuchaj i zobacz przykładowe realizacje.
            </p>

            <div className="relative flex items-center gap-3">
              <button
                type="button"
                onClick={handlePrevDemo}
                aria-label="Poprzedni przykład"
                className="hidden sm:grid place-items-center h-10 w-10 rounded-full border border-[#d8b06a] bg-[#fffaf2] text-[#8e5419] hover:bg-[#ffe0a2] transition-colors shrink-0 shadow-sm"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1">
                {visibleDemos.map((song) => (
                  <article key={song.id} className="text-center">
                    <button
                      type="button"
                      onClick={() => setActiveDemo(song)}
                      className="group relative block w-full overflow-hidden rounded-2xl bg-[#0a1827] shadow-lg border border-[#d8b06a]/50"
                    >
                      <div className="relative aspect-video w-full">
                        <Image
                          src={song.image}
                          alt={song.title}
                          fill
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                          sizes="(max-width: 768px) 100vw, 380px"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent flex flex-col justify-between p-3.5 text-left">
                          <span className="text-lg sm:text-xl font-extrabold italic text-[#ffe0a2] drop-shadow">
                            {song.title}
                          </span>
                          <div className="flex items-center justify-between text-[11px] text-white/90 font-medium">
                            <span>▶ 0:00 / {song.durationLabel}</span>
                            <span className="inline-flex items-center gap-1.5">
                              <SpeakerWaveIcon className="h-3.5 w-3.5" />
                              <ArrowsPointingOutIcon className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </div>
                        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center h-12 w-12 rounded-full border-2 border-white bg-black/55 text-white group-hover:scale-110 transition-transform">
                          <PlayIcon className="h-5 w-5 ml-0.5" />
                        </span>
                      </div>
                    </button>
                    <p className="mt-2.5 text-sm font-bold text-[#101a2b]">{song.occasionLabel}</p>
                  </article>
                ))}
              </div>

              <button
                type="button"
                onClick={handleNextDemo}
                aria-label="Następny przykład"
                className="hidden sm:grid place-items-center h-10 w-10 rounded-full border border-[#d8b06a] bg-[#fffaf2] text-[#8e5419] hover:bg-[#ffe0a2] transition-colors shrink-0 shadow-sm"
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </section>

        {/* DLACZEGO WARTO */}
        <section className="bg-navy-bokeh py-10 sm:py-12">
          <div className="max-w-7xl w-[92%] mx-auto">
            <h2 className="section-heading text-2xl sm:text-4xl font-extrabold text-white mb-8">
              Dlaczego warto?
            </h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
              <article className="px-3 lg:border-r lg:border-[#b9a17a]/35">
                <UserMinusIcon className="h-9 w-9 mx-auto text-[#edc77f] mb-2" />
                <h3 className="text-lg font-bold text-white">29 zł na lata</h3>
                <p className="text-sm text-white/80 mt-1">
                  Mniej niż koszt bukietu kwiatów. Znacznie więcej emocji — bez rejestracji.
                </p>
              </article>

              <article className="px-3 lg:border-r lg:border-[#b9a17a]/35">
                <BoltIcon className="h-9 w-9 mx-auto text-[#edc77f] mb-2" />
                <h3 className="text-lg font-bold text-white">Automatyczna realizacja</h3>
                <p className="text-sm text-white/80 mt-1">
                  Tworzymy piosenkę automatycznie po potwierdzeniu płatności.
                </p>
              </article>

              <article className="px-3 lg:border-r lg:border-[#b9a17a]/35">
                <MusicalNoteIcon className="h-9 w-9 mx-auto text-[#edc77f] mb-2" />
                <h3 className="text-lg font-bold text-white">MP3 + MP4</h3>
                <p className="text-sm text-white/80 mt-1">
                  Otrzymujesz piosenkę audio i animowany teledysk Full HD.
                </p>
              </article>

              <article className="px-3">
                <div className="flex items-center justify-center gap-2.5 text-[#edc77f] mb-2 h-9">
                  <span className="rounded-md border border-[#edc77f]/60 px-1.5 py-0.5 text-[11px] font-extrabold">
                    YT
                  </span>
                  <span className="rounded-full border border-[#edc77f]/60 px-2 py-0.5 text-[11px] font-extrabold">
                    f
                  </span>
                  <span className="rounded-md border border-[#edc77f]/60 px-1.5 py-0.5 text-[11px] font-extrabold">
                    IG
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">Udostępnij w sieci</h3>
                <p className="text-sm text-white/80 mt-1">
                  YouTube, Facebook i Instagram zgodnie z warunkami publikacji.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="bg-cream-section py-10 sm:py-12 scroll-mt-20">
          <div className="max-w-7xl w-[92%] mx-auto">
            <h2 className="section-heading text-2xl sm:text-4xl font-extrabold text-[#101a2b] mb-8">
              Najczęściej zadawane pytania
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-x-7">
              {FAQ_ITEMS.map((item) => (
                <details
                  key={item.question}
                  className="group rounded-xl border border-[#e6d6bd] bg-[#fffaf2] px-4 py-3.5 shadow-sm"
                >
                  <summary className="flex items-center justify-between gap-3 cursor-pointer list-none font-bold text-[#101a2b] text-sm sm:text-base">
                    <span>{item.question}</span>
                    <span className="text-[#ac732d] text-lg font-bold group-open:hidden">+</span>
                    <span className="text-[#ac732d] text-lg font-bold hidden group-open:inline">−</span>
                  </summary>
                  <p className="mt-2.5 text-sm text-[#2b3545] leading-relaxed">{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />

      <VideoPreviewModal song={activeDemo} onClose={() => setActiveDemo(null)} />
    </div>
  );
}
