"use client";

import { useState } from "react";
import Image from "next/image";
import { Dancing_Script } from "next/font/google";
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, GiftIcon, HeartIcon, MusicalNoteIcon, PencilSquareIcon, PlayCircleIcon, UsersIcon } from "@heroicons/react/24/outline";
import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";
import { OrderForm } from "@/components/generator/OrderForm";
import { formatPricePln } from "@/lib/config";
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
  { title: "Tworzymy piosenkę", Icon: MusicalNoteIcon, text: "Przygotowujemy oryginalny tekst, muzykę i wokal." },
  { title: "Odbierz i podaruj", Icon: GiftIcon, text: "Na e-mail dostaniesz link do teledysku na YouTube. Wyślij go bliskiej osobie lub obejrzyjcie klip razem." },
];
const reviews = [
  { name: "Kasia", photo: "kasia", caption: "Piosenka dla mamy", quote: "To był najbardziej wzruszający prezent, jaki kiedykolwiek podarowałam! Mama płakała ze szczęścia." },
  { name: "Michał", photo: "michal", caption: "Piosenka dla partnerki", quote: "Świetny pomysł i cudowna realizacja. Tekst idealnie oddał naszą historię. Polecam z całego serca!" },
  { name: "Ania", photo: "ania", caption: "Piosenka na rocznicę", quote: "Profesjonalnie, szybko i z ogromnym wyczuciem. Prezent, który naprawdę robi wrażenie!" },
];
function OrderLink() {
  return <a className="wine-button" href="#zamow"><MusicalNoteIcon /> Stwórz piosenkę za {formatPricePln()} <ArrowRightIcon /></a>;
}

export function LandingPage() {
  const [review, setReview] = useState(0);
  return <div className={`gift-site ${script.variable}`}>
    <SiteHeader home />
    <main>
      <section className="gift-hero"><div className="gift-wrap hero-pitch">
          <div className="hero-art" aria-hidden="true" />
          {/* Phones: three people listening, like our ad graphic. */}
          <Image className="hero-people" src="/images/hero-people.webp" width={941} height={436} alt="" priority sizes="100vw" />
          <div className="hero-copy"><p className="eyebrow">Piosenka z teledyskiem na prezent</p>
            <h1><span className="hero-title-wide">Piosenka z teledyskiem<br />i piękną dedykacją<br />dla bliskiej osoby</span><span className="hero-title-short"><span>Piosenka i teledysk</span> <em>z dedykacją</em> <span>dla kogoś bliskiego</span><HeartIcon aria-hidden="true" /></span></h1>
            <p className="intro">Nie musisz szukać idealnych słów. Kilka zdań o bliskiej osobie zamienimy w piosenkę z teledyskiem i piękną dedykacją na ekranie. Gotowy film wyślesz jednym linkiem — SMS-em lub w komunikatorze.</p>
            <OrderLink />
            <ul className="hero-perks"><li><MusicalNoteIcon />Piosenka z wokalem</li><li><PlayCircleIcon />Teledysk wideo</li><li><HeartIcon />Piękna dedykacja</li></ul>
          </div>
      </div></section>
      <blockquote className="gift-wrap gift-message">„Piosenka była gotowa w kilka minut, tekst idealnie oddawał naszą historię, a wzruszenie i łzy radości sprawiły, że to prezent, do którego będziemy wracać przez lata.”</blockquote>
      <section className="gift-wrap sample-film" aria-labelledby="przyklad-title">
        <h2 id="przyklad-title" className="lined">Zobacz przykładowy teledysk</h2>
        <p className="subline">Tak wygląda gotowy prezent: piosenka z imieniem, dedykacja na ekranie i teledysk.</p>
        {/* From our own server, not YouTube: no ads before the film. Loads only after Play. */}
        <video
          src="/videos/przyklad-teledysku.mp4"
          poster="/videos/przyklad-teledysku.jpg"
          controls
          playsInline
          preload="none"
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          width={1280}
          height={720}
        >Twoja przeglądarka nie odtwarza wideo.</video>
      </section>
      <div className="gift-wrap order-wrap"><OrderForm /></div>
      <div className="gift-wrap sections">
        <section id="jak"><h2 className="lined">Jak to działa?</h2><p className="subline">Zamówienie wyjątkowej, spersonalizowanej piosenki jest proste i szybkie.</p>
          <ol className="gift-steps">{steps.map(({title, Icon, text}, i) => <li key={title}><span className="medallion"><Icon /><b>{i + 1}</b></span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
        </section>
        <section id="dla-kogo"><h2 className="lined">Dla kogo tworzymy piosenki?</h2><p className="subline">Na każdą ważną okazję i dla bliskich, którzy zasługują na coś wyjątkowego.</p>
          <div className="audiences">{audiences.map(({title, photo, Icon, text}) => <article key={title}>
            <Image src={`/images/${photo}.webp`} width={320} height={150} alt="" /><div><h3><Icon />{title}</h3><p>{text}</p></div>
          </article>)}</div>
        </section>
        <section id="opinie"><h2 className="lined">Co mówią nasi klienci?</h2><p className="subline">Setki wzruszonych osób, tysiące wyjątkowych historii.</p>
          <div className="review-row"><button className="review-arrow" aria-label="Poprzednia opinia" onClick={() => setReview((review + reviews.length - 1) % reviews.length)}><ChevronLeftIcon /></button>
            {reviews.map(({name, photo, caption, quote}, i) => <figure key={name} data-active={review === i}>
              <span className="stars" aria-label="5 na 5 gwiazdek">★★★★★</span><blockquote>„{quote}”</blockquote>
              <figcaption><Image src={`/images/${photo}.webp`} alt="" width={40} height={40} /><span><b>{name}</b><small>{caption}</small></span></figcaption>
            </figure>)}
            <button className="review-arrow" aria-label="Następna opinia" onClick={() => setReview((review + 1) % reviews.length)}><ChevronRightIcon /></button>
          </div><div className="review-dots" aria-hidden="true">{reviews.map((r,i) => <i key={r.name} data-active={review === i} />)}</div>
        </section>
      </div>
      <section className="gift-banner"><div><h2>Stwórz prezent,<br />który zostaje w sercu na lata</h2><p>Zamów spersonalizowaną piosenkę już dziś i podaruj bliskiej osobie prawdziwe emocje.</p></div><OrderLink /></section>
    </main>
    <SiteFooter />
  </div>;
}
