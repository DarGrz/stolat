import type { Metadata } from "next";
import Link from "next/link";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { LegalBullets, LegalDocument, LegalList, LegalSection } from "@/components/legal/LegalDocument";
import { APP_CONFIG, LEGAL_ADDRESS, LEGAL_ENTITY, formatPricePln } from "@/lib/config";

export const metadata: Metadata = {
  title: "Regulamin",
  description: "Regulamin świadczenia usług cyfrowych w serwisie StoLatCi.pl.",
  alternates: { canonical: "/regulamin" },
};

const mail = (
  <a href={`mailto:${LEGAL_ENTITY.email}`} className="underline font-semibold">
    {LEGAL_ENTITY.email}
  </a>
);

export default function TermsPage() {
  return (
    <MarketingSubpage
      title="Regulamin serwisu StoLatCi.pl"
      lead={`Obowiązuje od ${APP_CONFIG.termsVersion.split("-").reverse().join(".")} r.`}
      showCta={false}
    >
      <LegalDocument>
        <LegalSection title="§1. Postanowienia ogólne">
          <LegalList>
            <li>
              Regulamin określa zasady korzystania z serwisu internetowego dostępnego pod adresem{" "}
              <strong>stolatci.pl</strong> (dalej: „Serwis”) oraz zasady zamawiania i dostarczania treści cyfrowych.
            </li>
            <li>
              Serwis prowadzi <strong>{LEGAL_ENTITY.name}</strong>, {LEGAL_ADDRESS}, NIP {LEGAL_ENTITY.nip}{" "}
              (dalej: „Usługodawca”). Kontakt: {mail}.
            </li>
            <li>
              Regulamin jest udostępniany nieodpłatnie przed zawarciem umowy w sposób umożliwiający jego pozyskanie,
              odtworzenie i utrwalenie (np. wydruk lub zapis do pliku PDF).
            </li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§2. Definicje">
          <LegalBullets>
            <li><strong>Klient</strong> – osoba fizyczna, osoba prawna lub jednostka organizacyjna składająca Zamówienie.</li>
            <li><strong>Konsument</strong> – Klient będący osobą fizyczną, zawierający umowę niezwiązaną bezpośrednio z jego działalnością gospodarczą lub zawodową.</li>
            <li><strong>Przedsiębiorca na prawach konsumenta</strong> – osoba fizyczna prowadząca działalność gospodarczą, dla której umowa nie ma charakteru zawodowego (art. 38a ustawy o prawach konsumenta).</li>
            <li><strong>Utwór</strong> – spersonalizowana piosenka wraz z animowanym teledyskiem, przygotowana na podstawie danych podanych w Zamówieniu, dostarczana w formie cyfrowej.</li>
            <li><strong>Zamówienie</strong> – oświadczenie woli Klienta złożone przez formularz w Serwisie, zmierzające do zawarcia umowy o dostarczenie Utworu.</li>
            <li><strong>Solenizant</strong> – osoba, dla której zamawiany jest Utwór.</li>
          </LegalBullets>
        </LegalSection>

        <LegalSection title="§3. Wymagania techniczne">
          <LegalList>
            <li>Do korzystania z Serwisu potrzebne jest urządzenie z dostępem do internetu, aktualna przeglądarka internetowa z włączoną obsługą JavaScript oraz aktywny adres e-mail.</li>
            <li>Do odtworzenia Utworu potrzebne jest oprogramowanie obsługujące pliki MP3 i MP4 lub dostęp do serwisu YouTube.</li>
            <li>Zakazane jest dostarczanie przez Klienta treści o charakterze bezprawnym, w tym treści obraźliwych, naruszających dobra osobiste lub prawa osób trzecich.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§4. Przedmiot i cena usługi">
          <LegalList>
            <li>Usługodawca przygotowuje i dostarcza Utwór na podstawie danych podanych w Zamówieniu: imienia Solenizanta, okazji, opcjonalnie wieku, zainteresowań i dedykacji oraz wybranego nastroju.</li>
            <li>Tekst, muzyka i animacje Utworu są tworzone z wykorzystaniem narzędzi sztucznej inteligencji. Każdy Utwór jest unikalny, a jego ostateczna forma artystyczna (melodia, aranżacja, dobór słów) należy do Usługodawcy i może różnić się od oczekiwań Klienta, o ile odpowiada danym z Zamówienia.</li>
            <li>Cena Utworu wynosi <strong>{formatPricePln()}</strong> brutto i jest ceną ostateczną, zawierającą podatek VAT. Usługodawca nie pobiera dodatkowych opłat.</li>
            <li>Ceny prezentowane w Serwisie nie wiążą w odniesieniu do Zamówień złożonych przed ich zmianą.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§5. Składanie zamówień i płatność">
          <LegalList>
            <li>W celu złożenia Zamówienia Klient wypełnia formularz, akceptuje Regulamin i Politykę prywatności oraz dokonuje płatności.</li>
            <li>Płatności obsługują operatorzy: Stripe Payments Europe Ltd. (BLIK, karty płatnicze, portfele cyfrowe) oraz PayU S.A. z siedzibą w Poznaniu, ul. Grunwaldzka 186, 60-166 Poznań (szybkie przelewy bankowe i inne metody PayU). Dostępne metody płatności są wyświetlane w formularzu Zamówienia i na stronie płatności operatora.</li>
            <li>Umowa zostaje zawarta z chwilą otrzymania przez Usługodawcę potwierdzenia płatności. Potwierdzenie zawarcia umowy wraz z linkiem do strony Zamówienia Klient otrzymuje na podany adres e-mail.</li>
            <li>Klient odpowiada za poprawność danych podanych w Zamówieniu, w szczególności pisowni imienia Solenizanta i adresu e-mail. Utwór jest generowany automatycznie na podstawie tych danych, dlatego Usługodawca nie wprowadza zmian ani poprawek na życzenie Klienta (np. zmiany tekstu, melodii, stylu lub błędów w danych podanych przez Klienta). Każda zmiana wymaga złożenia nowego Zamówienia.</li>
            <li>Dokument sprzedaży (paragon lub faktura) przesyłany jest w formie elektronicznej, na co Klient wyraża zgodę.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§6. Dostarczenie Utworu i publikacja">
          <LegalList>
            <li>Utwór jest generowany automatycznie, a jego realizacja rozpoczyna się natychmiast po zaksięgowaniu płatności. Utwór dostarczany jest zazwyczaj w ciągu kilku minut, a w przypadku problemów technicznych nie później niż w ciągu 48 godzin od zawarcia umowy. Klient otrzymuje e-mail z linkiem do strony Zamówienia, na której znajdują się pliki MP3 i MP4 oraz link do teledysku w serwisie YouTube.</li>
            <li>
              Integralną częścią usługi jest publiczna publikacja teledysku na kanale YouTube oraz stronie Facebook StoLatCi.pl. Akceptując Regulamin, Klient wyraża zgodę na publikację Utworu w tych miejscach oraz jego krótkich fragmentów w mediach społecznościowych StoLatCi.pl (YouTube Shorts, Instagram Reels, Facebook Reels). W opublikowanym Utworze mogą znaleźć się imię, okazja, dedykacja i inne informacje podane w Zamówieniu. Nie należy podawać nazwisk, danych kontaktowych ani danych wrażliwych.
            </li>
            <li>Klient oświadcza, że jest uprawniony do podania imienia Solenizanta i innych danych w celu przygotowania i publikacji Utworu.</li>
            <li>Klient może w każdej chwili zażądać wycofania publikacji, pisząc na adres {mail}. Usługodawca usunie lub ukryje materiał niezwłocznie, nie później niż w ciągu 7 dni.</li>
            <li>Pliki na stronie Zamówienia są dostępne do pobrania przez co najmniej 10 dni od dostarczenia Utworu. Po tym czasie mogą zostać usunięte z serwerów — Klient powinien je zapisać na własnym urządzeniu.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§7. Licencja">
          <LegalList>
            <li>Z chwilą dostarczenia Klient otrzymuje nieodpłatną (w ramach ceny), niewyłączną, nieograniczoną czasowo i terytorialnie licencję na korzystanie z Utworu do celów osobistych i okolicznościowych, w tym na jego odtwarzanie, przekazywanie Solenizantowi oraz udostępnianie w prywatnych kanałach i mediach społecznościowych.</li>
            <li>Licencja nie obejmuje komercyjnego wykorzystania Utworu, w szczególności jego sprzedaży, użycia w reklamie lub dystrybucji w serwisach streamingowych.</li>
            <li>Usługodawca zachowuje prawo do korzystania z Utworu w zakresie opisanym w §6 ust. 2.</li>
          </LegalList>
        </LegalSection>

        <LegalSection id="odstapienie" title="§8. Prawo odstąpienia od umowy">
          <LegalList>
            <li>Konsument i Przedsiębiorca na prawach konsumenta może odstąpić od umowy w terminie 14 dni od jej zawarcia bez podawania przyczyny, wysyłając oświadczenie na adres {mail} lub na adres korespondencyjny Usługodawcy.</li>
            <li>
              Zgodnie z art. 38 ust. 1 pkt 13 ustawy z dnia 30 maja 2014 r. o prawach konsumenta prawo odstąpienia <strong>nie przysługuje</strong> w odniesieniu do umowy o dostarczanie treści cyfrowych niedostarczanych na nośniku materialnym, jeżeli Usługodawca rozpoczął świadczenie za wyraźną i uprzednią zgodą Klienta, który został poinformowany przed rozpoczęciem świadczenia, że po jego spełnieniu utraci prawo odstąpienia od umowy, i przyjął to do wiadomości, a Usługodawca przekazał Klientowi potwierdzenie zawarcia umowy.
            </li>
            <li>Akceptując Regulamin w formularzu, Klient wyraźnie żąda rozpoczęcia realizacji od razu po płatności, przed upływem terminu do odstąpienia od umowy, i przyjmuje do wiadomości utratę prawa odstąpienia po spełnieniu świadczenia.</li>
            <li>Potwierdzenie zawarcia umowy, obejmujące potwierdzenie udzielonej zgody i przyjęcia do wiadomości utraty prawa odstąpienia, Usługodawca przesyła na adres e-mail Klienta (trwały nośnik) niezwłocznie po zaksięgowaniu płatności.</li>
            <li>Prawo odstąpienia przysługuje w pełni, jeżeli realizacja z jakiegokolwiek powodu nie została rozpoczęta.</li>
            <li>W przypadku skutecznego odstąpienia Usługodawca zwraca płatność niezwłocznie, nie później niż w terminie 14 dni, przy użyciu takiej samej metody płatności, jakiej użył Klient.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§9. Reklamacje">
          <LegalList>
            <li>Usługodawca odpowiada za zgodność Utworu z umową na zasadach określonych w rozdziale 5b ustawy o prawach konsumenta (wobec Konsumentów i Przedsiębiorców na prawach konsumenta).</li>
            <li>Reklamację można złożyć na adres {mail}, podając adres e-mail użyty przy Zamówieniu, opis problemu oraz oczekiwany sposób rozwiązania.</li>
            <li>Usługodawca odpowiada na reklamację w terminie 14 dni od jej otrzymania.</li>
            <li>Niezgodnością z umową jest w szczególności: użycie w Utworze innego imienia lub okazji niż podane w Zamówieniu, brak dostarczenia Utworu lub wady techniczne plików uniemożliwiające ich odtworzenie. Niezgodnością z umową nie są: błędy w danych podanych przez Klienta ani subiektywna ocena walorów artystycznych Utworu (melodii, wokalu, doboru słów).</li>
            <li>W razie uznania reklamacji Usługodawca dostarczy Utwór zgodny z umową albo — jeżeli ponowne wygenerowanie byłoby niemożliwe lub wymagałoby nadmiernych kosztów — zwróci Klientowi cenę. Nie ogranicza to uprawnień Konsumenta wynikających z rozdziału 5b ustawy o prawach konsumenta.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§10. Pozasądowe rozwiązywanie sporów">
          <p>
            Konsument może skorzystać z pozasądowych sposobów rozpatrywania reklamacji i dochodzenia roszczeń, w tym zwrócić się o pomoc do miejskiego lub powiatowego rzecznika konsumentów albo do Wojewódzkiego Inspektoratu Inspekcji Handlowej. Informacje dostępne są na stronie{" "}
            <a href="https://uokik.gov.pl" target="_blank" rel="noopener noreferrer" className="underline">uokik.gov.pl</a>.
          </p>
        </LegalSection>

        <LegalSection title="§11. Dane osobowe">
          <p>
            Administratorem danych osobowych jest Usługodawca. Szczegółowe informacje zawiera{" "}
            <Link href="/polityka-prywatnosci" className="underline font-semibold">Polityka prywatności</Link>.
          </p>
        </LegalSection>

        <LegalSection title="§12. Postanowienia końcowe">
          <LegalList>
            <li>Usługodawca może zmienić Regulamin z ważnych przyczyn (zmiana przepisów, zmiana sposobu świadczenia usług). Do Zamówień złożonych przed zmianą stosuje się Regulamin w brzmieniu z dnia złożenia Zamówienia.</li>
            <li>W sprawach nieuregulowanych zastosowanie mają przepisy prawa polskiego, w szczególności Kodeksu cywilnego i ustawy o prawach konsumenta.</li>
            <li>Postanowienia Regulaminu nie ograniczają uprawnień Konsumentów wynikających z bezwzględnie obowiązujących przepisów prawa.</li>
          </LegalList>
        </LegalSection>
      </LegalDocument>
    </MarketingSubpage>
  );
}
