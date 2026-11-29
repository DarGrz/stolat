import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { APP_CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  title: "Polityka prywatności",
  description: "Zasady przetwarzania danych osobowych i prywatności w serwisie StoLatCi.pl.",
};

export default function PrivacyPage() {
  return (
    <MarketingSubpage
      title="Polityka prywatności"
      lead="Szanujemy prywatność Twoją i osób obdarowywanych. Zbieramy wyłącznie dane niezbędne do realizacji zamówienia."
      showCta={false}
    >
      <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 space-y-4 text-sm text-[#2b3545]">
        <h2 className="text-base font-extrabold text-[#101a2b]">1. Minimalizacja danych</h2>
        <p>
          W formularzu zamówienia nie wymagamy nazwiska, adresu zamieszkania ani zdjęć solenizanta. Adres e-mail służy wyłącznie do dostarczenia zamówienia i dokumentu sprzedaży.
        </p>
        <h2 className="text-base font-extrabold text-[#101a2b]">2. Prywatność materiałów</h2>
        <p>
          Domyślnie materiały pozostają prywatne. Publiczne udostępnienie fragmentów w mediach społecznościowych następuje wyłącznie po udzieleniu odrębnej zgody i pozytywnej weryfikacji prywatności.
        </p>
        <h2 className="text-base font-extrabold text-[#101a2b]">3. Kontakt i żądanie usunięcia</h2>
        <p>
          W sprawie danych osobowych lub usunięcia opublikowanego materiału skontaktuj się pod adresem{" "}
          <a href={`mailto:${APP_CONFIG.supportEmail}`} className="underline font-bold">
            {APP_CONFIG.supportEmail}
          </a>.
        </p>
      </div>
    </MarketingSubpage>
  );
}
