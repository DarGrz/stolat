import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { DEMO_SONGS } from "@/lib/demo-data";

export const metadata: Metadata = {
  title: "Przykładowe piosenki i teledyski",
  description: "Posłuchaj i zobacz przykładowe spersonalizowane piosenki okolicznościowe StoLatCi.pl.",
};

export default function ExamplesPage() {
  return (
    <MarketingSubpage
      title="Przykładowe piosenki i teledyski"
      lead="Każdy utwór powstaje indywidualnie na podstawie imienia, okazji i pasji obdarowywanej osoby."
    >
      <div className="grid gap-6 md:grid-cols-3">
        {DEMO_SONGS.map((song) => (
          <article
            key={song.id}
            className="rounded-2xl overflow-hidden bg-[#fffaf2] border border-[#e6d6bd] shadow-sm"
          >
            <div className="relative aspect-video w-full">
              <video controls playsInline preload="none" poster={song.image} src={song.videoUrl} aria-label={song.title} className="h-full w-full object-cover" />
            </div>
            <div className="p-4">
              <h2 className="font-extrabold text-base">{song.title}</h2>
              <p className="text-xs font-semibold text-[#8e5419] mt-0.5">{song.occasionLabel}</p>
              <p className="text-sm text-[#2b3545] mt-2">{song.subtitle}</p>
            </div>
          </article>
        ))}
      </div>
    </MarketingSubpage>
  );
}
