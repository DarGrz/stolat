import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";

export const metadata: Metadata = {
  title: "Piosenka na imieniny",
  description: "Spersonalizowana piosenka imieninowa z wokalem i teledyskiem na prezent.",
};

export default function NameDaySongPage() {
  return (
    <MarketingSubpage
      title="Piosenka na imieniny"
      lead="Zaskocz bliską osobę w dniu jej imienin oryginalną piosenką stworzoną specjalnie dla niej."
    >
      <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 space-y-3 text-sm text-[#2b3545]">
        <p>
          Wybierz opcję Imieniny w formularzu, podaj imię oraz kilka słów o zainteresowaniach solenizanta, a otrzymasz gotowy plik MP3 oraz teledysk MP4 do wspólnego świętowania.
        </p>
      </div>
    </MarketingSubpage>
  );
}
