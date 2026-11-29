import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { FAQ_ITEMS } from "@/lib/demo-data";

export const metadata: Metadata = {
  title: "Najczęściej zadawane pytania (FAQ)",
  description: "Odpowiedzi na najczęstsze pytania o zamawianie spersonalizowanych piosenek na StoLatCi.pl.",
};

export default function FaqPage() {
  return (
    <MarketingSubpage
      title="Najczęściej zadawane pytania"
      lead="Wszystko, co warto wiedzieć przed zamówieniem muzycznego prezentu."
    >
      <div className="grid gap-4">
        {FAQ_ITEMS.map((item) => (
          <div key={item.question} className="rounded-xl bg-[#fffaf2] border border-[#e6d6bd] p-5">
            <h2 className="font-extrabold text-base text-[#101a2b]">{item.question}</h2>
            <p className="mt-2 text-sm text-[#2b3545]">{item.answer}</p>
          </div>
        ))}
      </div>
    </MarketingSubpage>
  );
}
