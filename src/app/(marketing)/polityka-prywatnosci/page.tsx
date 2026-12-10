import type { Metadata } from "next";
import { MarketingSubpage } from "@/components/marketing/MarketingSubpage";
import { LegalBullets, LegalDocument, LegalList, LegalSection } from "@/components/legal/LegalDocument";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";
import { APP_CONFIG, LEGAL_ADDRESS, LEGAL_ENTITY } from "@/lib/config";

export const metadata: Metadata = {
  title: "Polityka prywatności",
  description: "Zasady przetwarzania danych osobowych i plików cookies w serwisie StoLatCi.pl.",
  alternates: { canonical: "/polityka-prywatnosci" },
};

const mail = (
  <a href={`mailto:${LEGAL_ENTITY.email}`} className="underline font-semibold">
    {LEGAL_ENTITY.email}
  </a>
);

export default function PrivacyPage() {
  return (
    <MarketingSubpage
      title="Polityka prywatności"
      lead="Zbieramy tylko te dane, które są potrzebne, żeby stworzyć i dostarczyć piosenkę. Poniżej wyjaśniamy, co się z nimi dzieje."
      showCta={false}
    >
      <LegalDocument>
        <LegalSection title="1. Administrator danych">
          <p>
            Administratorem danych osobowych jest <strong>{LEGAL_ENTITY.name}</strong>, {LEGAL_ADDRESS}, NIP{" "}
            {LEGAL_ENTITY.nip} (dalej: „Administrator”). We wszystkich sprawach dotyczących danych osobowych możesz
            pisać na adres {mail}.
          </p>
        </LegalSection>

        <LegalSection title="2. Jakie dane przetwarzamy">
          <LegalBullets>
            <li><strong>Dane Zamawiającego:</strong> adres e-mail, opcjonalnie treść dedykacji.</li>
            <li><strong>Dane Solenizanta:</strong> imię, okazja, opcjonalnie wiek i zainteresowania — wyłącznie w zakresie podanym w formularzu. Nie zbieramy nazwisk, adresów ani zdjęć.</li>
            <li><strong>Dane transakcyjne:</strong> kwota, status i identyfikator płatności. Danych karty nie otrzymujemy — przetwarza je wyłącznie operator płatności.</li>
            <li><strong>Dane techniczne:</strong> adres IP, typ przeglądarki, logi serwera, a po wyrażeniu zgody — dane analityczne o korzystaniu z Serwisu.</li>
            <li><strong>Źródło wejścia:</strong> przy każdym wejściu do Serwisu oraz przy Zamówieniu — adres IP, typ urządzenia i przeglądarki oraz to, skąd trafiłeś do Serwisu (strona odsyłająca, pierwsza odwiedzona strona i parametry linku, np. kampanii reklamowej). Zapisujemy je na serwerze, bez plików cookies.</li>
          </LegalBullets>
          <p>
            Podając dane Solenizanta, oświadczasz, że masz prawo je przekazać w celu przygotowania i publikacji
            piosenki. Prosimy, nie wpisuj w polu zainteresowań danych wrażliwych (np. o zdrowiu).
          </p>
        </LegalSection>

        <LegalSection title="3. Cele i podstawy prawne przetwarzania">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#e6d6bd]">
                  <th className="py-2 pr-4 font-bold text-[#101a2b]">Cel</th>
                  <th className="py-2 font-bold text-[#101a2b]">Podstawa (RODO)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe3cf]">
                <tr><td className="py-2 pr-4">Przygotowanie i dostarczenie piosenki, obsługa płatności, kontakt w sprawie Zamówienia</td><td className="py-2">art. 6 ust. 1 lit. b — wykonanie umowy</td></tr>
                <tr><td className="py-2 pr-4">Publikacja teledysku na YouTube i Facebooku oraz fragmentów w mediach społecznościowych StoLatCi.pl</td><td className="py-2">art. 6 ust. 1 lit. a — zgoda (nieobowiązkowe pole na stronie Zamówienia, pod odsłuchem początku piosenki, albo wybór opcji „Koncert Życzeń” w formularzu; bez niej teledysk nie jest publikowany)</td></tr>
                <tr><td className="py-2 pr-4">Opcja „Karta ze zdjęciem”: sprawdzenie zdjęć dodanych w formularzu (twarze, wiek, treści niedozwolone) i przygotowanie na ich podstawie karty oraz teledysku z wizerunkiem osób ze zdjęć. Zdjęć nie używamy do identyfikacji osób, a teledysku ze zdjęciem nie publikujemy</td><td className="py-2">art. 6 ust. 1 lit. b — wykonanie umowy (zamawiający oświadcza, że osoby ze zdjęć zgodziły się na użycie ich wizerunku); wobec osób ze zdjęć — art. 6 ust. 1 lit. f, prawnie uzasadniony interes polegający na wykonaniu zamówienia</td></tr>
                <tr><td className="py-2 pr-4">Wystawienie i przechowywanie dokumentów sprzedaży</td><td className="py-2">art. 6 ust. 1 lit. c — obowiązek prawny (przepisy podatkowe)</td></tr>
                <tr><td className="py-2 pr-4">Rozpatrywanie reklamacji, ustalenie i dochodzenie roszczeń, bezpieczeństwo Serwisu</td><td className="py-2">art. 6 ust. 1 lit. f — prawnie uzasadniony interes</td></tr>
                <tr><td className="py-2 pr-4">Do trzech przypomnień e-mailem o niedokończonej płatności Zamówienia (w ciągu 48 godzin od Zamówienia, nie w nocy), z linkiem do jej dokończenia. Przypomnienia dotyczą wyłącznie tego Zamówienia i kończą się po płatności</td><td className="py-2">art. 6 ust. 1 lit. b — działania na żądanie osoby przed zawarciem umowy</td></tr>
                <tr><td className="py-2 pr-4">Wysyłanie e-mailem informacji o nowościach i okazjach StoLatCi.pl</td><td className="py-2">art. 6 ust. 1 lit. a — zgoda (nieobowiązkowe pole w formularzu zamówienia), wyrażona także na podstawie przepisów o komunikacji elektronicznej; zgodę możesz wycofać w każdej chwili, pisząc na {mail}</td></tr>
                <tr><td className="py-2 pr-4">Ocena, które źródła i kampanie przyprowadzają klientów, oraz wykrywanie nadużyć (źródło wejścia, adres IP i urządzenie zapisane przy wejściu do Serwisu i przy Zamówieniu)</td><td className="py-2">art. 6 ust. 1 lit. f — prawnie uzasadniony interes</td></tr>
                <tr><td className="py-2 pr-4">Statystyki i marketing (pliki cookies analityczne i marketingowe)</td><td className="py-2">art. 6 ust. 1 lit. a — zgoda</td></tr>
              </tbody>
            </table>
          </div>
          <p>Podanie danych jest dobrowolne, ale niezbędne do złożenia Zamówienia. Nie podejmujemy decyzji opartych wyłącznie na zautomatyzowanym przetwarzaniu, które wywoływałyby wobec Ciebie skutki prawne.</p>
        </LegalSection>

        <LegalSection title="4. Komu przekazujemy dane">
          <p>Dane powierzamy wyłącznie zaufanym dostawcom, którzy pomagają nam świadczyć usługę:</p>
          <LegalBullets>
            <li><strong>Vercel Inc.</strong> — hosting Serwisu,</li>
            <li><strong>Supabase Inc.</strong> — baza danych i przechowywanie plików,</li>
            <li><strong>Stripe Payments Europe Ltd.</strong> — obsługa płatności (jako odrębny administrator w zakresie danych płatniczych),</li>
            <li><strong>PayU S.A.</strong> (Poznań) — obsługa płatności przelewem i innymi metodami PayU (jako odrębny administrator w zakresie danych płatniczych),</li>
            <li><strong>OpenAI Ireland Ltd. / OpenAI, L.L.C.</strong> — przygotowanie tekstu piosenki, grafiki i opisu filmu, a przy opcji „Karta ze zdjęciem” — grafiki na podstawie zdjęć,</li>
            <li><strong>Google LLC / Google Ireland Ltd.</strong> — animacja grafiki (Gemini), sprawdzenie zdjęć przy opcji „Karta ze zdjęciem” oraz publikacja na YouTube,</li>
            <li><strong>Meta Platforms</strong> — publikacja teledysku i jego fragmentów na Facebooku oraz fragmentów na Instagramie,</li>
            <li><strong>TikTok</strong> — publikacja fragmentów teledysku na profilu StoLatCi.pl w serwisie TikTok,</li>
            <li><strong>Post for Me</strong> — przekazanie fragmentów teledysku do publikacji w serwisie TikTok,</li>
            <li><strong>Kie.ai</strong> oraz zapasowo <strong>sunoapi.org</strong> i <strong>MusicAPI.ai</strong> — generowanie muzyki,</li>
            <li><strong>Railway Corp.</strong> — renderowanie wideo,</li>
            <li><strong>LH.pl sp. z o.o.</strong> — wysyłka wiadomości e-mail,</li>
            <li>dostawcy systemu do wystawiania dokumentów sprzedaży oraz podmioty świadczące usługi księgowe,</li>
            <li>po wyrażeniu zgody — dostawcy narzędzi analitycznych i marketingowych (np. Google Analytics, Google Ads i Meta Pixel, uruchamiane przez Google Tag Manager; przed zgodą narzędzia Google działają w trybie ograniczonym opisanym w pkt 7).</li>
          </LegalBullets>
          <p>
            Do narzędzi AI przekazujemy wyłącznie dane potrzebne do stworzenia piosenki (imię, okazja, wiek,
            zainteresowania), a jeśli wybierzesz opcję „Karta ze zdjęciem” — także zdjęcia dodane w formularzu; nigdy Twojego adresu e-mail. Część dostawców ma siedzibę w USA. Przekazanie danych poza
            Europejski Obszar Gospodarczy odbywa się na podstawie decyzji Komisji Europejskiej (EU-U.S. Data Privacy
            Framework) lub standardowych klauzul umownych. Kopię zabezpieczeń możesz otrzymać, pisząc na {mail}.
          </p>
          <p>Dane mogą być też udostępnione organom publicznym, jeśli wymagają tego przepisy prawa.</p>
        </LegalSection>

        <LegalSection title="5. Jak długo przechowujemy dane">
          <LegalBullets>
            <li>Pliki audio i wideo na naszych serwerach — do 10 dni od dostarczenia piosenki. Teledysk opublikowany za Twoją zgodą na naszym kanale YouTube przechowujemy dłużej, aby odtwarzać go w Koncercie Życzeń (transmisji na żywo na tym kanale) — do wycofania publikacji.</li>
            <li>Zdjęcia dodane przy opcji „Karta ze zdjęciem” — zdjęcie niewykorzystane w Zamówieniu do 24 godzin; zdjęcia nieopłaconego Zamówienia do 48 godzin; pozostałe do 10 dni od dostarczenia piosenki (razem z plikami audio i wideo). Osoba ze zdjęcia może zażądać wcześniejszego usunięcia, pisząc na {mail}.</li>
            <li>Dane Zamówienia — przez czas realizacji umowy, a następnie do upływu terminu przedawnienia roszczeń.</li>
            <li>Dokumenty sprzedaży — 5 lat od końca roku podatkowego, w którym je wystawiono.</li>
            <li>Teledysk opublikowany na YouTube lub Facebooku oraz jego fragmenty w mediach społecznościowych — do czasu zgłoszenia prośby o ich usunięcie.</li>
            <li>Dane przetwarzane na podstawie zgody — do jej wycofania.</li>
          </LegalBullets>
        </LegalSection>

        <LegalSection title="6. Twoje prawa">
          <p>Masz prawo do:</p>
          <LegalBullets>
            <li>dostępu do swoich danych i otrzymania ich kopii,</li>
            <li>sprostowania, usunięcia lub ograniczenia przetwarzania danych,</li>
            <li>przenoszenia danych,</li>
            <li>wniesienia sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie,</li>
            <li>wycofania zgody w dowolnym momencie — bez wpływu na zgodność z prawem przetwarzania przed jej wycofaniem,</li>
            <li>
              wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa,{" "}
              <a href="https://uodo.gov.pl" target="_blank" rel="noopener noreferrer" className="underline">uodo.gov.pl</a>).
            </li>
          </LegalBullets>
          <p>Aby skorzystać z praw, napisz na {mail}. Odpowiemy w ciągu miesiąca. Solenizant może w każdej chwili zażądać usunięcia opublikowanego teledysku.</p>
        </LegalSection>

        <LegalSection id="cookies" title="7. Pliki cookies">
          <LegalList>
            <li>
              <strong>Niezbędne</strong> — zapewniają działanie Serwisu: zapamiętanie Twoich wyborów dotyczących
              cookies, obsługa płatności i bezpieczeństwo. Nie wymagają zgody.
            </li>
            <li>
              <strong>Analityczne</strong> — pomagają nam zrozumieć, jak korzystasz z Serwisu (np. Google Analytics).
              Używamy ich wyłącznie po wyrażeniu zgody.
            </li>
            <li>
              <strong>Marketingowe</strong> — służą do mierzenia skuteczności reklam i ich personalizacji, m.in. za pomocą Meta Pixel i Google Ads. Używamy ich
              wyłącznie po wyrażeniu zgody. Po tej zgodzie informację o zakupie (z zaszyfrowanym skrótem adresu e-mail, adresem IP
              i identyfikatorem kliknięcia reklamy) przekazujemy też z naszego serwera do Meta (Conversions API), aby zmierzyć skuteczność reklamy.
              Również po tej zgodzie Google Ads (konwersje rozszerzone) odczytuje adres e-mail wpisany w formularzu zamówienia
              i przekazuje Google wyłącznie jego zaszyfrowany skrót (SHA-256), aby powiązać zakup z kliknięciem reklamy.
            </li>
          </LegalList>
          <p>
            Stosujemy Google Consent Mode v2: do czasu wyrażenia zgody narzędzia Google działają w trybie
            ograniczonym i nie zapisują cookies analitycznych ani reklamowych. Swoją decyzję możesz zmienić w każdej
            chwili: <CookieSettingsLink className="underline font-semibold" />. Cookies możesz też usunąć w
            ustawieniach przeglądarki.
          </p>
        </LegalSection>

        <LegalSection title="8. Bezpieczeństwo">
          <p>
            Połączenie z Serwisem jest szyfrowane (HTTPS). Linki do zamówień zawierają losowe, trudne do odgadnięcia
            tokeny, a w bazie przechowujemy wyłącznie ich skróty. Dostęp do danych mają tylko upoważnione osoby.
          </p>
        </LegalSection>

        <LegalSection title="9. Zmiany polityki">
          <p>
            O istotnych zmianach poinformujemy na tej stronie. Aktualna wersja obowiązuje od{" "}
            {APP_CONFIG.termsVersion.split("-").reverse().join(".")} r.
          </p>
        </LegalSection>
      </LegalDocument>
    </MarketingSubpage>
  );
}
