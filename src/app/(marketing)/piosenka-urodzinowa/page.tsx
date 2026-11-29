import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";

export const metadata: Metadata = {
  title: "Piosenka urodzinowa z imieniem",
  description: "Zamów wyjątkową piosenkę urodzinową z imieniem solenizanta i animowanym teledyskiem.",
};

export default function BirthdaySongPage() {
  return (
    <MarketingSubpage
      title="Piosenka urodzinowa z imieniem"
      lead="Zamiast zwykłych życzeń podaruj spersonalizowany utwór, w którym padnie imię solenizanta, jego wiek i ulubione pasje."
    >
      <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 space-y-3 text-sm text-[#2b3545]">
        <p>
          Piosenka urodzinowa na StoLatCi.pl to połączenie oryginalnego polskiego tekstu, chwytliwego refrenu i klimatycznego teledysku 16:9. Idealny prezent na 18., 30., 40., 50., 60. urodziny oraz każdą inną rocznicę.
        </p>
      </div>
    </MarketingSubpage>
  );
}
