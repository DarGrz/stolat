"use client";

import { useState } from "react";
import Link from "next/link";
import { Bars3Icon, GiftIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";
import { LEGAL_ADDRESS, LEGAL_ENTITY } from "@/lib/config";

/** Header of the home page and the subpages; on subpages the section links lead back home. */
export function SiteHeader({ home = false }: { home?: boolean }) {
  const [menu, setMenu] = useState(false);
  const base = home ? "" : "/";
  return <header className="gift-header"><div className="gift-wrap">
    <Link className="gift-brand" href="/" aria-label="Strona główna StoLatCi.pl"><GiftIcon /><span>StoLatCi.pl<small>Piosenki na prezent</small></span></Link>
    <button className="menu-toggle" onClick={() => setMenu(!menu)} aria-label={menu ? "Zamknij menu" : "Otwórz menu"} aria-controls="gift-nav" aria-expanded={menu}>{menu ? <XMarkIcon /> : <Bars3Icon />}</button>
    <nav id="gift-nav" aria-label="Menu główne" data-open={menu} onClick={() => setMenu(false)}>
      <a href={`${base}#jak`}>Jak to działa?</a><a href={`${base}#dla-kogo`}>Okazje</a><a href={`${base}#opinie`}>Opinie</a><Link href="/faq">FAQ</Link><a className="wine-button" href={`${base}#zamow`}><GiftIcon /> Zamów piosenkę</a>
    </nav>
  </div></header>;
}

export function SiteFooter() {
  return <footer className="gift-footer"><div><Link href="/jak-to-dziala">Jak to działa</Link><Link href="/faq">FAQ</Link><Link href="/kontakt">Kontakt</Link><Link href="/regulamin">Regulamin</Link><Link href="/polityka-prywatnosci">Polityka prywatności</Link><CookieSettingsLink /></div><small>{LEGAL_ENTITY.name} · {LEGAL_ADDRESS} · NIP {LEGAL_ENTITY.nip}</small></footer>;
}
