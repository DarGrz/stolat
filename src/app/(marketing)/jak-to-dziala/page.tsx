import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";

export const metadata: Metadata = {
  title: "Jak to działa?",
  description: "Sprawdź w 3 prostych krokach, jak powstaje Twoja spersonalizowana piosenka z teledyskiem na StoLatCi.pl.",
};

export default function HowItWorksPage() {
  return (
    <MarketingSubpage
      title="Jak to działa?"
      lead="Od krótkiego formularza do gotowego teledysku MP4 i pliku MP3 w trzech prostych krokach."
    >
      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6">
          <h2 className="text-lg font-extrabold mb-2">1. Podajesz okazję i szczegóły</h2>
          <p className="text-sm text-[#2b3545]">
            Wybierasz urodziny, imieniny lub własną okazję, wpisujesz imię, opcjonalny wiek i zainteresowania solenizanta.
          </p>
        </div>
        <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6">
          <h2 className="text-lg font-extrabold mb-2">2. Tworzymy utwór i animację</h2>
          <p className="text-sm text-[#2b3545]">
            Po opłaceniu zamówienia przygotowujemy oryginalny tekst, muzykę z wokalem oraz teledysk dopasowany do okazji i do osoby, dla której jest piosenka.
          </p>
        </div>
        <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6">
          <h2 className="text-lg font-extrabold mb-2">3. Pobierasz i wręczasz prezent</h2>
          <p className="text-sm text-[#2b3545]">
            Otrzymujesz e-mail z prywatnym linkiem do strony zamówienia, skąd pobierzesz MP3, MP4 oraz link do YouTube.
          </p>
        </div>
      </div>
    </MarketingSubpage>
  );
}
