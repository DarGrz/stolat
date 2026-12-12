"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Dancing_Script } from "next/font/google";
import { ArrowRightIcon, FilmIcon, GiftIcon, HeartIcon, MicrophoneIcon, MusicalNoteIcon, PencilSquareIcon, UsersIcon } from "@heroicons/react/24/outline";
import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";
import { OrderStarter, OrderWizard } from "@/components/generator/OrderWizard";
import { REVIEWS } from "@/lib/reviews";
import "./landing.css";

const script = Dancing_Script({ subsets: ["latin", "latin-ext"], weight: "700", display: "swap", variable: "--script" });

const audiences = [
  { title: "Dla mamy", photo: "flowers", Icon: HeartIcon, text: "Wzruszająca piosenka pełna ciepła i wdzięczności." },
  { title: "Dla taty", photo: "watch", Icon: GiftIcon, text: "Oryginalny utwór z przesłaniem i dobrą energią." },
  { title: "Dla partnera", photo: "hearts", Icon: HeartIcon, text: "Romantyczna piosenka o Waszej historii. Na rocznicę, walentynki lub po prostu z miłości." },
  { title: "Dla przyjaciela", photo: "friends", Icon: UsersIcon, text: "Wyjątkowa piosenka, która podkreśli Waszą przyjaźń i wspólne wspomnienia." },
];
const steps = [
  { title: "Podaj szczegóły", Icon: PencilSquareIcon, text: "Wybierz okazję i opisz osobę, dla której tworzymy piosenkę." },
  { title: "Tworzymy klip", Icon: MusicalNoteIcon, text: "Piszemy tekst, nagrywamy muzykę i wokal, a do tego składamy elegancki teledysk z dedykacją." },
  { title: "Odbierz i podaruj", Icon: GiftIcon, text: "Na e-mail dostaniesz link do teledysku na YouTube. Wyślij go bliskiej osobie lub obejrzyjcie klip razem." },
];
const reviews = REVIEWS;
/** Headphones in the Heroicons outline style (the set has none). */
function HeadphonesIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 15V12a8.25 8.25 0 0 1 16.5 0v3" />
    <rect x="3.75" y="13.5" width="4" height="7" rx="1.75" />
    <rect x="16.25" y="13.5" width="4" height="7" rx="1.75" />
  </svg>;
}

function OrderLink() {
  return <a className="wine-button" href="#zamow"><MusicalNoteIcon /> Stwórz piosenkę <ArrowRightIcon /></a>;
}

/**
 * Reviews on phones: one card at a time, swiped with a finger (or dragged with a mouse) or picked
 * with the dots, going on by itself every 5 s until the visitor touches it (then it stays put);
 * paused under the mouse or keyboard focus. On wide screens all three stand side by side.
 */
function useReviewSlider() {
  const rowRef = useRef<HTMLDivElement>(null);
  const [review, setReview] = useState(0);
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const at = () => Math.round(row.scrollLeft / Math.max(1, row.clientWidth));
    const go = (i: number) => row.scrollTo({ left: i * row.clientWidth, behavior: "smooth" });
    let stopped = false;
    let hovered = false;
    let drag: { x: number; left: number; id: number } | null = null;
    const onScroll = () => setReview(at());
    const down = (e: PointerEvent) => {
      stopped = true;
      if (e.pointerType !== "mouse" || row.scrollWidth <= row.clientWidth + 2) return;
      drag = { x: e.clientX, left: row.scrollLeft, id: e.pointerId };
      row.setPointerCapture(e.pointerId);
      row.dataset.dragging = "true";
    };
    const move = (e: PointerEvent) => { if (drag) row.scrollLeft = drag.left - (e.clientX - drag.x); };
    const up = () => {
      if (!drag) return;
      const moved = row.scrollLeft - drag.left;
      const from = Math.round(drag.left / row.clientWidth);
      drag = null;
      delete row.dataset.dragging;
      // A short pull is enough to go to the next card.
      go(Math.abs(moved) > 40 ? Math.min(row.children.length - 1, Math.max(0, from + Math.sign(moved))) : from);
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setInterval(() => {
      if (reduced || stopped || hovered || drag || document.hidden || row.matches(":focus-within") || row.scrollWidth <= row.clientWidth + 2) return;
      go((at() + 1) % row.children.length);
    }, 5000);
    const enter = () => { hovered = true; };
    const leave = () => { hovered = false; };
    const stop = () => { stopped = true; };
    const dots = row.parentElement?.querySelector(".review-dots");
    row.addEventListener("scroll", onScroll, { passive: true });
    row.addEventListener("mouseenter", enter);
    row.addEventListener("mouseleave", leave);
    dots?.addEventListener("click", stop);
    row.addEventListener("pointerdown", down);
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", up);
    row.addEventListener("pointercancel", up);
    return () => {
      window.clearInterval(timer);
      row.removeEventListener("scroll", onScroll);
      row.removeEventListener("mouseenter", enter);
      row.removeEventListener("mouseleave", leave);
      dots?.removeEventListener("click", stop);
      row.removeEventListener("pointerdown", down);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", up);
      row.removeEventListener("pointercancel", up);
    };
  }, []);
  const show = (i: number) => {
    const row = rowRef.current;
    if (row) row.scrollTo({ left: i * row.clientWidth, behavior: "smooth" });
  };
  return { rowRef, review, show };
}

export function LandingPage({ payments }: { payments?: React.ReactNode }) {
  const { rowRef, review, show } = useReviewSlider();
  return <div className={`gift-site ${script.variable}`}>
    <SiteHeader home />
    <main id="tresc">
      <section className="gift-hero"><div className="gift-wrap hero-pitch">
          <div className="hero-art" aria-hidden="true" />
          {/* Phones, Christmas: a woman listening with headphones in a snowy Christmas scene. */}
          <Image className="hero-people" src="/images/hero-xmas.webp" width={1100} height={619} alt="" priority sizes="100vw" />
          <div className="hero-copy"><p className="eyebrow">Piosenka z teledyskiem na prezent</p>
            <div className="hero-card">
              <h1><span className="hero-title-wide">Piosenka z teledyskiem<br />i piękną dedykacją<br />dla bliskiej osoby</span><span className="hero-title-short"><span>Wyjątkowy prezent</span> <em>dla bliskiej osoby</em></span></h1>
              <svg className="hero-ornament" viewBox="0 0 300 30" aria-hidden="true">
                <path d="M8 17 C40 9 72 9 104 15 S128 21 134 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M292 17 C260 9 228 9 196 15 S172 21 166 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M150 26 C140 19 136 15 136 11 C136 7 139 5 142.5 5 C146 5 148.5 7.5 150 10 C151.5 7.5 154 5 157.5 5 C161 5 164 7 164 11 C164 15 160 19 150 26 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              </svg>
              <p className="hero-sub">Piosenka i teledysk z dedykacją, które wzruszają i zostają na lata.</p>
              <span className="hero-card-ribbon" aria-hidden="true" />
              <Image className="hero-bow" src="/images/hero-bow.webp" width={480} height={515} alt="" priority sizes="110px" />
            </div>
            <p className="intro">Nie dostajesz samego pliku z piosenką. Z kilku zdań o bliskiej osobie tworzymy cały klip: oryginalną piosenkę, elegancki teledysk i dedykację na ekranie. Gotowy film wyślesz jednym linkiem, SMS-em lub w komunikatorze.</p>
            {/* The same on phones and computers: every call to action reads "Stwórz piosenkę" with a note. */}
            <a className="wine-button hero-cta" href="#zamow"><MusicalNoteIcon /> Stwórz piosenkę <ArrowRightIcon /></a>
            <ul className="hero-perks"><li><MicrophoneIcon />Piosenka<br />z wokalem</li><li><FilmIcon />Piękny<br />teledysk</li><li><HeartIcon />Osobista<br />dedykacja</li></ul>
            <p className="hero-sample"><HeadphonesIcon /><span><b>Najpierw posłuchaj,</b> później zdecyduj.</span><svg className="hero-rays" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true"><path d="M6 3 9 8M15 10l6-2M13 17l6 3" /></svg></p>
          </div>
          {/* Phones: snow, fir twigs, baubles and a gift under the hero. */}
          <Image className="hero-decor" src="/images/hero-xmas-bottom.webp" width={1100} height={619} alt="" sizes="100vw" />
      </div></section>
      <figure className="gift-wrap hero-quote"><span className="stars" aria-label="5 na 5 gwiazdek">★★★★★</span><q>„Piosenka była gotowa w kilka minut, tekst idealnie oddawał naszą historię, a wzruszenie i łzy radości sprawiły, że to prezent, do którego będziemy wracać przez lata.”</q></figure>
      <div className="gift-wrap order-wrap"><OrderStarter /></div>
      <div className="gift-wrap sections">
        <section id="jak"><h2 className="lined">Jak to działa?</h2><p className="subline">Ty opisujesz bliską osobę, a my tworzymy cały klip z dedykacją.</p>
          <ol className="gift-steps">{steps.map(({title, Icon, text}, i) => <li key={title}><span className="medallion"><Icon /><b>{i + 1}</b></span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
        </section>
        <section id="dla-kogo"><h2 className="lined">Dla kogo tworzymy piosenki?</h2><p className="subline">Na każdą ważną okazję i dla bliskich, którzy zasługują na coś wyjątkowego.</p>
          <div className="audiences">{audiences.map(({title, photo, Icon, text}) => <article key={title}>
            <Image src={`/images/${photo}.webp`} width={320} height={150} alt="" /><div><h3><Icon />{title}</h3><p>{text}</p></div>
          </article>)}</div>
        </section>
        <section id="opinie"><h2 className="lined">Co mówią nasi klienci?</h2><p className="subline">Setki wzruszonych osób, tysiące wyjątkowych historii.</p>
          <div className="review-row" ref={rowRef}>
            {reviews.map(({name, photo, caption, quote}, i) => <figure key={name} data-active={review === i}>
              <span className="stars" aria-label="5 na 5 gwiazdek">★★★★★</span><blockquote>„{quote}”</blockquote>
              <figcaption><Image src={`/images/${photo}.webp`} alt="" width={40} height={40} /><span><b>{name}</b><small>{caption}</small></span></figcaption>
            </figure>)}
          </div><div className="review-dots">{reviews.map((r,i) => <button key={r.name} type="button" aria-label={`Opinia ${i + 1} z ${reviews.length}`} aria-current={review === i} onClick={() => show(i)} />)}</div>
        </section>
      </div>
      <section className="gift-banner"><div><h2>Stwórz prezent,<br />który zostaje w sercu na lata</h2><p>Podaruj nie samą piosenkę, ale elegancki klip z dedykacją, do którego bliska osoba będzie wracać.</p></div><OrderLink /></section>
    </main>
    <SiteFooter payments={payments} />
    <OrderWizard />
  </div>;
}
