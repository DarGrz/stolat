"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Bars3Icon, GiftIcon, MusicalNoteIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";
import { LEGAL_ADDRESS, LEGAL_ENTITY } from "@/lib/config";

/** Header of the home page and the subpages; on subpages the section links lead back home. */
export function SiteHeader({ home = false }: { home?: boolean }) {
  const [menu, setMenu] = useState(false);
  const base = home ? "" : "/";
  return <><a className="skip-link" href="#tresc">Przejdź do treści</a><header className="gift-header"><div className="gift-wrap">
    <Link className="gift-brand" href="/" aria-label="Strona główna StoLatCi.pl"><GiftIcon /><span><span translate="no">StoLatCi.pl</span><small>Piosenki na prezent</small></span></Link>
    <button className="menu-toggle" onClick={() => setMenu(!menu)} aria-label={menu ? "Zamknij menu" : "Otwórz menu"} aria-controls="gift-nav" aria-expanded={menu}>{menu ? <XMarkIcon /> : <Bars3Icon />}</button>
    <nav id="gift-nav" aria-label="Menu główne" data-open={menu} onClick={() => setMenu(false)}>
      <a href={`${base}#jak`}>Jak to działa?</a><a href={`${base}#dla-kogo`}>Okazje</a><a href={`${base}#opinie`}>Opinie</a><Link href="/faq">FAQ</Link><a className="wine-button" href={`${base}#zamow`}><MusicalNoteIcon /> Stwórz piosenkę</a>
    </nav>
  </div></header></>;
}

/** `payments`: the payment methods strip (PaymentStrip, a server component passed in by the page). */
export function SiteFooter({ payments }: { payments?: ReactNode }) {
  return <footer className="gift-footer">
    {payments}
    <div><Link href="/jak-to-dziala">Jak to działa</Link><Link href="/faq">FAQ</Link><Link href="/regulamin#platnosci">Płatności i realizacja</Link><Link href="/regulamin#odstapienie">Zwroty i reklamacje</Link><Link href="/kontakt">Kontakt</Link><Link href="/regulamin">Regulamin</Link><Link href="/polityka-prywatnosci">Polityka prywatności</Link><CookieSettingsLink /></div><small>{LEGAL_ENTITY.name} · {LEGAL_ADDRESS} · NIP {LEGAL_ENTITY.nip}{LEGAL_ENTITY.regon ? ` · REGON ${LEGAL_ENTITY.regon}` : ""} · CEIDG · {LEGAL_ENTITY.email}</small></footer>;
}
