# StoLatCi.pl

Spersonalizowane piosenki okolicznościowe z wokalem i animowanym teledyskiem.

## Stos technologiczny

- **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS v4**, **Heroicons**
- **Walidacja**: Zod (`src/lib/validation/order.ts`)
- **Baza danych**: migracje SQL PostgreSQL / Supabase z politykami RLS (`supabase/migrations/0001_initial_schema.sql`)
- **Testy**: Vitest (`tests/`)

## Uruchomienie lokalne

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Weryfikacja

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Status integracji

Po włączeniu `PERFORMER_ENTRANCE_ENABLED=true` kartka przedstawia elegancko ubranych wykonawców po bokach w pełni czytelnej dedykacji: orkiestrę z solistą lub solistką, duet kobiety i mężczyzny albo pojedynczego wokalistę. Obsada jest wybierana przed generowaniem muzyki i zapisywana dla obu formatów; prompt muzyczny dopasowuje do niej głosy. Pierwszą sekundę filmu zajmuje kartka używana także jako miniatura. W animacji wykonawcy zbliżają się do środka i po około trzech sekundach filmu mogą lekko przysłonić brzegi napisu, nie zasłaniając imion ani strefy karaoke. Wygląd, liczba postaci, ich ruch i dokładny czas zależą od modeli AI. Dekoracje obejmują prezenty i szampana oraz, na urodziny, tort, róże, balony i świece. Układ zmienia się między zamówieniami. Na kremowym tle dominuje bordowa, kaligrafowana dedykacja z okazją, numerem urodzin i nadawcą (jeśli podano). Każda kartka, zarówno pozioma, jak i pionowa, zawiera też krótkie życzenia dopasowane do okazji. Zmiana nie regeneruje wcześniej zapisanych grafik ani nie zmienia istniejącej muzyki. Przed włączeniem flagi należy wdrożyć nową wersję workera montażowego; jego `/health` powinno zwrócić `features.performerEntrance: true`.

- **Strona główna**: responsywna kompozycja z grafikami WebP. Przycisk w sekcji powitalnej prowadzi do formularza bezpośrednio pod nią. Imię odbiorcy wpisuje się ręcznie; formularz wymaga adresu e-mail i zgód przed płatnością.
- **Checkout / Webhook Stripe / Fakturownia / Gemini / Muzyka / Veo / FFmpeg / Social Publisher**: przygotowane kontrakty API, walidacja serwerowa, hashowanie tokenów, idempotencja webhooków i tryb `mock` do czasu konfiguracji kluczy produkcyjnych w `.env.local`.
Po renderowaniu zamówienia worker zapisuje również pierwsze 30 sekund utworu jako osobny plik MP3. Klient może odtworzyć fragment na prywatnej stronie zamówienia; link w wiadomości o gotowym utworze prowadzi do tego odtwarzacza. Odsłuch nie zmienia zasad zwrotów.

Wybór okazji jest opcjonalny. Gdy klient jej nie poda, zamówienie jest zapisywane jako `custom` bez nazwy okazji, a piosenka i kartka zawierają uniwersalne życzenia.

## Pixel Meta i zakupy

Pixel `1324995137950790` działa po zgodzie na cookies marketingowe, tylko na publicznych stronach. Po powrocie ze Stripe serwer potwierdza płatność, a zdarzenie `Purchase` jest wysyłane z osobnej strony bez prywatnego linku zamówienia lub identyfikatora sesji w adresie. Kwota pochodzi ze Stripe. Wcześniej należy zastosować migrację `supabase/migrations/0009_meta_purchase_events.sql`; tabela zapobiega ponownemu zgłaszaniu tego samego zamówienia.

Pomiar przeglądarkowy może pominąć zakup, gdy klient nie wróci ze Stripe, odmówi zgody lub zablokuje Pixel. Nie blokuje to realizacji zamówienia. Nie dodawaj tego samego Piksela dodatkowo w Google Tag Manager, aby uniknąć podwójnego pomiaru.

## Publikacja na Facebooku

Integracja wysyła istniejący pełny film 16:9 jako film strony po przesłaniu go na YouTube oraz istniejący fragment 9:16 jako rolkę po przesłaniu go jako YouTube Short. Nie blokuje dostarczenia zamówienia. Osobna, zapisana przy zamówieniu wersja zgody dopuszcza wyłącznie nowe zamówienia: wcześniejsze nie są dodawane do kolejki, także po włączeniu integracji.

1. Przed wdrożeniem kodu zastosuj migrację `supabase/migrations/0008_facebook_publications.sql`. Dodaje ona pole zgody i kolejkę bez modyfikowania istniejących zamówień. Bez migracji nowy checkout nie będzie mógł zapisywać zamówień.
2. Utwórz aplikację Meta, połącz ją ze stroną Facebooka i uzyskaj Page Access Token od osoby z uprawnieniem `CREATE_CONTENT` oraz uprawnieniami `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Dostępność uprawnień i ewentualna weryfikacja aplikacji zależą od ustawień Meta.
3. W zmiennych środowiskowych serwera ustaw `FACEBOOK_PAGE_ID` i `FACEBOOK_PAGE_ACCESS_TOKEN`, a po sprawdzeniu konfiguracji `FACEBOOK_PUBLISH_ENABLED=true`. Nie umieszczaj tokenu w kodzie ani w zmiennych `NEXT_PUBLIC_*`. Token wymaga monitorowania ważności i uprawnień.
4. Po udanym przesłaniu na YouTube system wyzwala odpowiednią publikację Facebook bez osobnego harmonogramu. Jeśli wyzwolenie nie dotrze, oczekującą publikację można uruchomić w panelu. Nieudany YouTube Short można wznowić osobno, bez ponownego przesyłania pełnego filmu.

Panel administratora pokazuje osobny stan filmu i rolki. „Przesłano do Facebooka” oznacza zaakceptowanie żądania przez Meta, a nie potwierdzenie zakończenia przetwarzania. Błędy oraz przerwane lub niejednoznaczne próby wymagają sprawdzenia; system nie ponawia ich automatycznie, żeby uniknąć duplikatów. W panelu można wyzwolić oczekujące lub ponowić jednoznacznie nieudane publikacje. Przed ręczną ponowną publikacją sprawdź stronę Facebooka; stan „wymaga sprawdzenia” jest celowo zablokowany przed ponowieniem. Rolka bez wygenerowanego pionowego pliku lub udanego YouTube Short pozostaje w kolejce.

Oficjalne informacje: [publikacja filmów](https://developers.facebook.com/documentation/video-api/guides/publishing) i [publikacja rolek](https://developers.facebook.com/documentation/video-api/guides/reels-publishing).
