import React from "react";
import Link from "next/link";
import { ArrowRightIcon, MusicalNoteIcon } from "@heroicons/react/24/outline";
import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";
import { PaymentStrip } from "@/components/marketing/PaymentStrip";
import { formatPricePln } from "@/lib/config";
import "./landing.css";

interface MarketingSubpageProps {
  title: string;
  lead: string;
  children: React.ReactNode;
  showCta?: boolean;
}

/** Subpages (FAQ, contact, terms…) in the same look as the home page. */
export function MarketingSubpage({ title, lead, children, showCta = true }: MarketingSubpageProps) {
  return (
    <div className="gift-site subpage">
      <SiteHeader />
      <main>
        <section className="subpage-hero">
          <div className="gift-wrap">
            <p className="eyebrow">StoLatCi.pl · Piosenki na prezent</p>
            <h1>{title}</h1>
            <p className="subpage-lead">{lead}</p>
            {showCta && (
              <Link href="/#zamow" className="wine-button">
                <MusicalNoteIcon /> Stwórz piosenkę za {formatPricePln()} <ArrowRightIcon />
              </Link>
            )}
          </div>
        </section>
        <div className="gift-wrap subpage-content">{children}</div>
        {showCta && (
          <section className="gift-banner">
            <div><h2>Stwórz prezent,<br />który zostaje w sercu na lata</h2><p>Zamów spersonalizowaną piosenkę już dziś i podaruj bliskiej osobie prawdziwe emocje.</p></div>
            <Link href="/#zamow" className="wine-button"><MusicalNoteIcon /> Stwórz piosenkę za {formatPricePln()} <ArrowRightIcon /></Link>
          </section>
        )}
      </main>
      <SiteFooter payments={<PaymentStrip />} />
    </div>
  );
}
