import type { Metadata } from "next";
import Link from "next/link";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { LegalBullets, LegalDocument, LegalList, LegalSection } from "@/components/legal/LegalDocument";
import { APP_CONFIG, CONCERT_EXTRA_GROSZE, LEGAL_ADDRESS, LEGAL_ENTITY, PHOTO_EXTRA_GROSZE, formatPricePln } from "@/lib/config";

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
              Serwis prowadzi <strong>{LEGAL_ENTITY.name}</strong>, {LEGAL_ADDRESS}, prowadzący jednoosobową działalność gospodarczą
              wpisaną do Centralnej Ewidencji i Informacji o Działalności Gospodarczej (CEIDG), NIP {LEGAL_ENTITY.nip}
              {LEGAL_ENTITY.regon ? `, REGON ${LEGAL_ENTITY.regon}` : ""} (dalej: „Usługodawca”). Kontakt: {mail}.
            </li>
            <li>Reklamacje, oświadczenia o odstąpieniu od umowy i inną korespondencję Klient może kierować na adres e-mail {mail} lub na adres Usługodawcy podany powyżej.</li>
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
            <li>Utwór (treść cyfrowa) to plik wideo MP4 (Full HD, 16:9) z piosenką i teledyskiem oraz plik dźwiękowy MP3. Pliki można odtwarzać, zapisywać na własnym urządzeniu i przesyłać dalej w ramach licencji z §7. Działają na typowych komputerach, telefonach, tabletach i telewizorach z odtwarzaczem MP3/MP4 (np. Windows, macOS, Android, iOS) bez dodatkowych programów.</li>
            <li>Pliki nie są objęte technicznymi zabezpieczeniami (np. DRM) ograniczającymi ich odtwarzanie lub kopiowanie.</li>
            <li>Zakazane jest dostarczanie przez Klienta treści o charakterze bezprawnym, w tym treści obraźliwych, naruszających dobra osobiste lub prawa osób trzecich.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§4. Przedmiot i cena usługi">
          <LegalList>
            <li>Usługodawca przygotowuje i dostarcza Utwór na podstawie danych podanych w Zamówieniu: imienia Solenizanta, okazji, opcjonalnie wieku, zainteresowań i dedykacji oraz wybranego nastroju.</li>
            <li>Tekst, muzyka i animacje Utworu są tworzone z wykorzystaniem narzędzi sztucznej inteligencji. Każdy Utwór jest unikalny, a jego ostateczna forma artystyczna (melodia, aranżacja, dobór słów) należy do Usługodawcy i może różnić się od oczekiwań Klienta, o ile odpowiada danym z Zamówienia.</li>
            <li>Wybór „prezentu” w formularzu Zamówienia (tort, balony, niespodzianka, w grudniu także choinka z prezentami, święty Mikołaj lub trzej królowie, wokaliści: przystojny mężczyzna, piękna kobieta, duet lub zespół, albo muzycy: orkiestra dęta, orkiestra górnicza, zespół góralski, zespół folklorystyczny, król akordeonu lub kot w butach; przy „niespodziance” motyw jest losowany spośród przygotowanych przez Usługodawcę) oznacza wyłącznie <strong>główny motyw graficzny teledysku</strong>, czyli to, co zostanie przedstawione na obrazie i w animacji. Usługodawca nie dostarcza żadnych rzeczy ani usług fizycznych — przedmiotem umowy jest wyłącznie Utwór w formie cyfrowej. Motyw jest generowany z wykorzystaniem narzędzi sztucznej inteligencji i może różnić się w szczegółach od wyobrażeń Klienta.</li>
            <li>Cena Utworu wynosi <strong>{formatPricePln()}</strong> brutto i obejmuje wybór dowolnego motywu, wokalistów lub muzyków w teledysku. Za opcję „Koncert Życzeń” (odtworzenie Utworu w transmisji na żywo na kanale YouTube StoLatCi.pl) pobierana jest dopłata <strong>{formatPricePln(CONCERT_EXTRA_GROSZE)}</strong> brutto; Utwór jest odtwarzany po jego wykonaniu, w kolejności zgłoszeń, a Usługodawca może czasowo wstrzymać przyjmowanie zgłoszeń do Koncertu Życzeń. Za opcję „Karta ze zdjęciem” (§6 ust. 6) pobierana jest dopłata <strong>{formatPricePln(PHOTO_EXTRA_GROSZE)}</strong> brutto. Cena widoczna w podsumowaniu Zamówienia jest ceną ostateczną, zawierającą podatek VAT. Usługodawca nie pobiera dodatkowych opłat.</li>
            <li>Ceny prezentowane w Serwisie nie wiążą w odniesieniu do Zamówień złożonych przed ich zmianą.</li>
            <li>Umowa jest zawierana na czas oznaczony i ma charakter jednorazowy: wygasa z chwilą dostarczenia Utworu. Nie jest to subskrypcja i nie wiąże się z żadnymi płatnościami cyklicznymi ani minimalnym okresem zobowiązania Klienta.</li>
          </LegalList>
        </LegalSection>

        <LegalSection id="platnosci" title="§5. Składanie zamówień i płatność">
          <LegalList>
            <li>W celu złożenia Zamówienia Klient wypełnia formularz, akceptuje Regulamin i Politykę prywatności oraz dokonuje płatności.</li>
            <li>Płatności obsługują operatorzy: Stripe Payments Europe Ltd. (BLIK, karty płatnicze, portfele cyfrowe) oraz PayU S.A. z siedzibą w Poznaniu, ul. Grunwaldzka 186, 60-166 Poznań (szybkie przelewy bankowe i inne metody PayU). Dostępne metody płatności są wyświetlane w formularzu Zamówienia i na stronie płatności operatora.</li>
            <li>Dostępne formy płatności: BLIK, szybki przelew internetowy (pay-by-link), karta płatnicza (Visa, Mastercard) oraz portfele cyfrowe (Google Pay, Apple Pay) — w zakresie udostępnianym przez operatora płatności na danym urządzeniu. Usługodawca nie pobiera dodatkowych opłat za wybór formy płatności.</li>
            <li>Po wypełnieniu formularza Klient przechodzi przyciskiem „Stwórz piosenkę” do strony Zamówienia z podsumowaniem i ceną; ten krok nie rodzi obowiązku zapłaty. Zamówienie z obowiązkiem zapłaty Klient składa przyciskiem płatności na stronie Zamówienia lub na stronie operatora płatności (np. „Zapłać”). Płatność następuje z góry. Zamówienie nieopłacone w ciągu 48 godzin wygasa i nie jest realizowane.</li>
            <li>Umowa zostaje zawarta z chwilą otrzymania przez Usługodawcę potwierdzenia płatności. Potwierdzenie zawarcia umowy wraz z linkiem do strony Zamówienia Klient otrzymuje na podany adres e-mail.</li>
            <li>Klient odpowiada za poprawność danych podanych w Zamówieniu, w szczególności pisowni imienia Solenizanta i adresu e-mail. Utwór jest generowany automatycznie na podstawie tych danych, dlatego Usługodawca nie wprowadza zmian ani poprawek na życzenie Klienta (np. zmiany tekstu, melodii, stylu lub błędów w danych podanych przez Klienta). Każda zmiana wymaga złożenia nowego Zamówienia.</li>
            <li>Akceptując Regulamin, Klient wyraża zgodę na otrzymanie paragonu w postaci elektronicznej (e-paragonu), a w przypadku faktury — faktury elektronicznej. Dokument sprzedaży jest przesyłany na adres e-mail podany w Zamówieniu lub udostępniany w inny sposób elektroniczny; Usługodawca nie wydaje paragonu w formie papierowej.</li>
          </LegalList>
        </LegalSection>

        <LegalSection id="realizacja" title="§6. Dostarczenie Utworu i publikacja">
          <LegalList>
            <li>Utwór jest generowany automatycznie, a jego realizacja rozpoczyna się natychmiast po zaksięgowaniu płatności. Utwór dostarczany jest zazwyczaj w ciągu kilku minut, a w przypadku problemów technicznych nie później niż w ciągu 48 godzin od zawarcia umowy. Klient otrzymuje e-mail z linkiem do strony Zamówienia, na której znajdują się pliki MP3 i MP4, a jeżeli Klient wyraził zgodę na udostępnienie teledysku (ust. 2) — także link do teledysku w serwisie YouTube.</li>
            <li>
              Utwór jest publikowany w mediach społecznościowych StoLatCi.pl wyłącznie wtedy, gdy Klient wyrazi na to zgodę, zaznaczając nieobowiązkowe pole „Zaznacz, jeśli chcesz, żeby życzenia pojawiły się na naszym YouTube i Facebooku (fragmenty także na Instagramie i TikToku)” na stronie Zamówienia, pod odsłuchem początku piosenki (przed płatnością), albo wybierając w formularzu opcję „Koncert Życzeń”. Zgoda obejmuje publikację teledysku na kanale YouTube oraz stronie Facebook StoLatCi.pl, w tym jego odtwarzanie w transmisjach na żywo na tych kanałach (Koncert Życzeń), oraz krótkich fragmentów w mediach społecznościowych StoLatCi.pl (YouTube Shorts, Instagram Reels, Facebook Reels, TikTok). Bez tej zgody Utwór nie jest nigdzie publikowany, a Klient otrzymuje go wyłącznie na stronie Zamówienia; opcja „Koncert Życzeń” wymaga tej zgody. Brak zgody nie wpływa na cenę ani na realizację Zamówienia. W opublikowanym Utworze mogą znaleźć się imię, okazja, dedykacja i inne informacje podane w Zamówieniu. Nie należy podawać nazwisk, danych kontaktowych ani danych wrażliwych.
            </li>
            <li>Klient oświadcza, że jest uprawniony do podania imienia Solenizanta i innych danych w celu przygotowania i publikacji Utworu.</li>
            <li>Klient może w każdej chwili wycofać zgodę i zażądać wycofania publikacji, pisząc na adres {mail}. Usługodawca usunie lub ukryje materiał niezwłocznie, nie później niż w ciągu 7 dni.</li>
            <li>Pliki na stronie Zamówienia są dostępne do pobrania przez co najmniej 10 dni od dostarczenia Utworu. Po tym czasie mogą zostać usunięte z serwerów — Klient powinien je zapisać na własnym urządzeniu.</li>
            <li>
              Opcja „Karta ze zdjęciem”: Klient może dodać zdjęcie Solenizanta, a także własne zdjęcie, na podstawie których narzędzia AI przygotowują kartę i teledysk z wizerunkiem tych osób; obok Solenizanta może też wystąpić postać wygenerowana przez AI, która nie przedstawia istniejącej osoby. Klient oświadcza, że osoby na zdjęciach są pełnoletnie i zgodziły się na wykorzystanie ich wizerunku w tym celu, a zdjęcie nie narusza praw osób trzecich (w tym praw autorskich). Usługodawca automatycznie sprawdza zdjęcia i może odmówić użycia zdjęcia, na którym widać dziecko, nagość lub treści nieobyczajne, osobę publiczną albo zdjęcie pochodzące z internetu. Utwór ze zdjęciem nie jest publikowany w mediach społecznościowych StoLatCi.pl ani w Koncercie Życzeń — Klient otrzymuje go wyłącznie na stronie Zamówienia. Wizerunek jest odtwarzany przez narzędzia AI i może nieznacznie różnić się od zdjęcia. Zdjęcia są usuwane z serwerów wraz z innymi plikami Zamówienia (ust. 5), a w przypadku Zamówienia nieopłaconego — po 48 godzinach. Osoba widoczna na zdjęciu może zażądać usunięcia swojego wizerunku, pisząc na adres {mail}; Usługodawca usunie zdjęcia i pliki z jej wizerunkiem niezwłocznie, nie później niż w ciągu 7 dni.
            </li>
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

        <LegalSection id="reklamacje" title="§9. Reklamacje">
          <LegalList>
            <li>Usługodawca odpowiada za zgodność Utworu z umową na zasadach określonych w rozdziale 5b ustawy o prawach konsumenta (wobec Konsumentów i Przedsiębiorców na prawach konsumenta).</li>
            <li>Reklamację można złożyć na adres {mail}, podając adres e-mail użyty przy Zamówieniu, opis problemu oraz oczekiwany sposób rozwiązania.</li>
            <li>Usługodawca odpowiada na reklamację w terminie 14 dni od jej otrzymania.</li>
            <li>Niezgodnością z umową jest w szczególności: użycie w Utworze innego imienia lub okazji niż podane w Zamówieniu, brak dostarczenia Utworu lub wady techniczne plików uniemożliwiające ich odtworzenie. Niezgodnością z umową nie są: błędy w danych podanych przez Klienta ani subiektywna ocena walorów artystycznych Utworu (melodii, wokalu, doboru słów).</li>
            <li>W razie uznania reklamacji Usługodawca dostarczy Utwór zgodny z umową albo — jeżeli ponowne wygenerowanie byłoby niemożliwe lub wymagałoby nadmiernych kosztów — zwróci Klientowi cenę. Nie ogranicza to uprawnień Konsumenta wynikających z rozdziału 5b ustawy o prawach konsumenta.</li>
            <li>Zwrot ceny następuje niezwłocznie, nie później niż w terminie 14 dni, przy użyciu takiej samej metody płatności, jakiej użył Klient, chyba że Klient zgodzi się na inny sposób niewiążący się dla niego z kosztami.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§10. Ograniczenia realizacji, gwarancja i obsługa posprzedażna">
          <LegalList>
            <li>Usługa jest świadczona wyłącznie drogą elektroniczną, bez ograniczeń terytorialnych; utwory powstają w języku polskim, a płatności przyjmowane są w złotych polskich (PLN).</li>
            <li>Usługodawca może odmówić realizacji Zamówienia lub publikacji Utworu, jeżeli dane w Zamówieniu zawierają treści bezprawne, wulgarne, obraźliwe lub naruszające prawa osób trzecich (§3 ust. 5). W takim przypadku Klient otrzymuje zwrot całej zapłaconej ceny.</li>
            <li>Usługodawca nie udziela gwarancji handlowej na Utwór. Odpowiedzialność za zgodność Utworu z umową wynika z przepisów prawa (§9).</li>
            <li>Obsługa posprzedażna obejmuje pomoc przy pobieraniu i odtwarzaniu plików, ponowne przesłanie linku do Zamówienia oraz wycofanie publikacji (§6 ust. 4) — na życzenie zgłoszone na adres {mail}.</li>
            <li>Usługodawca nie stosuje kodeksu dobrych praktyk w rozumieniu ustawy z dnia 23 sierpnia 2007 r. o przeciwdziałaniu nieuczciwym praktykom rynkowym.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§11. Pozasądowe rozwiązywanie sporów">
          <p>
            Konsument może skorzystać z pozasądowych sposobów rozpatrywania reklamacji i dochodzenia roszczeń, w tym zwrócić się o pomoc do miejskiego lub powiatowego rzecznika konsumentów albo do Wojewódzkiego Inspektoratu Inspekcji Handlowej. Informacje dostępne są na stronie{" "}
            <a href="https://uokik.gov.pl" target="_blank" rel="noopener noreferrer" className="underline">uokik.gov.pl</a>.
          </p>
        </LegalSection>

        <LegalSection title="§12. Dane osobowe">
          <LegalList>
            <li>Administratorem danych osobowych Klientów jest Usługodawca. Dane są przetwarzane zgodnie z rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO) w celu zawarcia i wykonania umowy (art. 6 ust. 1 lit. b RODO), wypełnienia obowiązków prawnych, np. podatkowych (art. 6 ust. 1 lit. c RODO), oraz w prawnie uzasadnionym interesie Usługodawcy, np. dochodzenia roszczeń i oceny skuteczności źródeł zamówień (art. 6 ust. 1 lit. f RODO). Dane nie są wykorzystywane do wysyłki newslettera.</li>
            <li>W celu realizacji płatności dane są przekazywane operatorom płatności — PayU S.A. z siedzibą w Poznaniu oraz Stripe Payments Europe Ltd. — którzy są odrębnymi administratorami danych w zakresie płatności. Dane mogą być powierzone także dostawcom usług technicznych (hosting, poczta e-mail, narzędzia AI) wymienionym w Polityce prywatności.</li>
            <li>Usługodawca stosuje środki techniczne i organizacyjne chroniące dane, w szczególności szyfrowane połączenie (HTTPS) i ograniczony dostęp do danych.</li>
            <li>Klient ma prawo dostępu do swoich danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przeniesienia oraz wniesienia sprzeciwu, a także skargi do Prezesa UODO. Wnioski można kierować na adres {mail}. Szczegółowe informacje zawiera{" "}
              <Link href="/polityka-prywatnosci" className="underline font-semibold">Polityka prywatności</Link>.</li>
          </LegalList>
        </LegalSection>

        <LegalSection title="§13. Postanowienia końcowe">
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
