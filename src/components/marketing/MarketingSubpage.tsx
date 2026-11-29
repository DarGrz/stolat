import React from "react";
import Link from "next/link";
import { MusicalNoteIcon } from "@heroicons/react/24/solid";
import { Header } from "@/components/marketing/Header";
import { Footer } from "@/components/marketing/Footer";
import { formatPricePln } from "@/lib/config";

interface MarketingSubpageProps {
  title: string;
  lead: string;
  children: React.ReactNode;
  showCta?: boolean;
}

export function MarketingSubpage({
  title,
  lead,
  children,
  showCta = true,
}: MarketingSubpageProps) {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">
        <section className="bg-navy-bokeh py-12 sm:py-16 text-center">
          <div className="max-w-4xl w-[92%] mx-auto">
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              {title}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-white/85 max-w-2xl mx-auto">
              {lead}
            </p>
            {showCta && (
              <div className="mt-7">
                <Link href="/#zamow" className="btn-gold px-7 py-3.5 text-base sm:text-lg">
                  <MusicalNoteIcon className="h-5 w-5" />
                  <span>Stwórz piosenkę za {formatPricePln()}</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="bg-cream-section py-10 sm:py-14">
          <div className="max-w-4xl w-[92%] mx-auto text-[#101a2b] space-y-6">
            {children}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
