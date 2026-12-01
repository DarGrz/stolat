"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Dancing_Script } from "next/font/google";
import { ArrowRightIcon, Bars3Icon, ChevronLeftIcon, ChevronRightIcon, GiftIcon, HeartIcon, MusicalNoteIcon, PencilSquareIcon, UsersIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";
import { OrderForm } from "@/components/generator/OrderForm";
import { formatPricePln, LEGAL_ADDRESS, LEGAL_ENTITY } from "@/lib/config";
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
  const [menu, setMenu] = useState(false);
  const [review, setReview] = useState(0);
  return <div className={`gift-site ${script.variable}`}>
    <header className="gift-header"><div className="gift-wrap">
      <Link className="gift-brand" href="/" aria-label="Strona główna StoLatCi.pl"><GiftIcon /><span>StoLatCi.pl<small>Piosenki na prezent</small></span></Link>
      <button className="menu-toggle" onClick={() => setMenu(!menu)} aria-label={menu ? "Zamknij menu" : "Otwórz menu"} aria-controls="gift-nav" aria-expanded={menu}>{menu ? <XMarkIcon /> : <Bars3Icon />}</button>
      <nav id="gift-nav" aria-label="Menu główne" data-open={menu} onClick={() => setMenu(false)}>
        <a href="#jak">Jak to działa?</a><a href="#dla-kogo">Okazje</a><a href="#opinie">Opinie</a><Link href="/faq">FAQ</Link><a className="wine-button" href="#zamow"><GiftIcon /> Zamów piosenkę</a>
      </nav>
    </div></header>
    <main>
      <section className="gift-hero"><div className="gift-wrap hero-pitch">
          <div className="hero-art" aria-hidden="true" />
          {/* Phones: three people listening, like our ad graphic. */}
          <Image className="hero-people" src="/images/hero-people.webp" width={941} height={436} alt="" priority sizes="100vw" />
          <div className="hero-copy"><p className="eyebrow">Personalizowane piosenki na prezent</p>
            <h1><span className="hero-title-wide">Wyjątkowa piosenka<br />stworzona specjalnie<br />dla bliskiej osoby</span><span className="hero-title-short"><span>Zamów piosenkę</span> <em>z dedykacją</em> <span>dla kogoś bliskiego</span><HeartIcon aria-hidden="true" /></span></h1>
            <p className="intro">Nie musisz szukać idealnych słów. Kilka zdań o bliskiej osobie zamienimy w piosenkę na każdą okazję. Powie więcej niż bukiet kwiatów.</p>
            <OrderLink />
            <ul className="hero-perks"><li><GiftIcon />Wyjątkowy prezent</li><li><HeartIcon />Osobisty tekst</li><li><MusicalNoteIcon />Profesjonalne wykonanie</li></ul>
          </div>
      </div></section>
      <blockquote className="gift-wrap gift-message">„Piosenka była gotowa w kilka minut, tekst idealnie oddawał naszą historię, a wzruszenie i łzy radości sprawiły, że to prezent, do którego będziemy wracać przez lata.”</blockquote>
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
    <footer className="gift-footer"><div><Link href="/przyklady" id="przyklady">Przykładowe teledyski</Link><Link href="/faq" id="faq">FAQ</Link><Link href="/kontakt">Kontakt</Link><Link href="/regulamin">Regulamin</Link><Link href="/polityka-prywatnosci">Polityka prywatności</Link><CookieSettingsLink /></div><small>{LEGAL_ENTITY.name} · {LEGAL_ADDRESS} · NIP {LEGAL_ENTITY.nip}</small></footer>
  </div>;
}
