import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { APP_CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  title: "Kontakt",
  description: "Skontaktuj się z zespołem StoLatCi.pl w sprawie zamówienia, faktury lub pomocy technicznej.",
};

export default function ContactPage() {
  return (
    <MarketingSubpage
      title="Kontakt"
      lead="Masz pytania dotyczące zamówienia, faktury lub publikacji? Napisz do nas."
      showCta={false}
    >
      <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 space-y-3">
        <p className="text-sm text-[#2b3545]">
          Obsługa klienta i pytania ogólne:{" "}
          <a
            href={`mailto:${APP_CONFIG.supportEmail}`}
            className="font-bold text-[#8e5419] underline"
          >
            {APP_CONFIG.supportEmail}
          </a>
        </p>
        <p className="text-sm text-[#2b3545]">
          W wiadomości podaj numer lub link zamówienia, abyśmy mogli szybciej pomóc.
        </p>
      </div>
    </MarketingSubpage>
  );
}
