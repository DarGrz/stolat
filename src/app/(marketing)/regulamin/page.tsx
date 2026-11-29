import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { APP_CONFIG, formatPricePln } from "@/lib/config";

export const metadata: Metadata = {
  title: "Regulamin",
  description: "Regulamin świadczenia usług cyfrowych StoLatCi.pl.",
};

export default function TermsPage() {
  return (
    <MarketingSubpage
      title="Regulamin świadczenia usług"
      lead={`Wersja dokumentu: ${APP_CONFIG.termsVersion}`}
      showCta={false}
    >
      <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 space-y-4 text-sm text-[#2b3545]">
        <h2 className="text-base font-extrabold text-[#101a2b]">1. Przedmiot usługi</h2>
        <p>
          StoLatCi.pl umożliwia zamówienie spersonalizowanej piosenki z wokalem oraz animowanego teledysku w cenie {formatPricePln()} brutto (produkt cyfrowy).
        </p>
        <h2 className="text-base font-extrabold text-[#101a2b]">2. Dostarczenie i publikacja</h2>
        <p>
          Gotowy teledysk dostarczany jest w formie linku do strony zamówienia z plikami MP3 i MP4 oraz publicznego filmu na kanale YouTube StoLatCi.pl. Akceptując regulamin, zamawiający wyraża zgodę na publiczną publikację teledysku na kanale YouTube StoLatCi.pl oraz jego krótkich fragmentów w mediach społecznościowych StoLatCi.pl (YouTube Shorts, Instagram Reels, Facebook Reels) wyłącznie z podanym imieniem, okazją i ogólnymi życzeniami — bez nazwisk, danych kontaktowych ani danych prywatnych. W każdej chwili można zgłosić prośbę o wycofanie publikacji na adres {APP_CONFIG.supportEmail}.
        </p>
        <h2 className="text-base font-extrabold text-[#101a2b]">3. Prawa i treści cyfrowe</h2>
        <p>
          Klient otrzymuje niewyłączną licencję do użytku osobistego i okolicznościowego. Ze względu na spersonalizowany charakter treści cyfrowych dostarczanych na żądanie, po rozpoczęciu realizacji prawo odstąpienia od umowy podlega ograniczeniom przewidzianym w przepisach o prawach konsumenta.
        </p>
      </div>
    </MarketingSubpage>
  );
}
