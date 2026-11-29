# StoLatCi.pl — kompletna specyfikacja projektu dla Google Antigravity

## 1. Cel i model biznesowy

Zbuduj rzeczywistą, produkcyjną aplikację internetową StoLatCi.pl na polski rynek. Klient zamawia spersonalizowaną piosenkę okolicznościową z wokalem i indywidualną animacją. System automatycznie przyjmuje płatność, wystawia dokument sprzedaży, generuje tekst, muzykę i animację, montuje teledysk, publikuje materiały na platformach społecznościowych i dostarcza klientowi link oraz pliki.

Trzy filary biznesu:
- Sprzedaż piosenek: początkowo jeden produkt za 29,99 zł brutto, bez abonamentów i rejestracji klienta.
- Pozyskiwanie klientów organicznie przez YouTube, Shorts, Facebook Reels i Instagram Reels.
- Dodatkowe przychody z monetyzacji wyświetleń, wyłącznie po spełnieniu warunków programów platform. Nie zakładaj gwarantowanego przychodu ani kwalifikacji masowo generowanych filmów.

Docelowa grupa odbiorców: osoby 30+, przede wszystkim 40+. Produkt ma być prostym, emocjonalnym prezentem dla bliskiej osoby, nie skomplikowanym narzędziem AI. Polski interfejs, polskie piosenki, PLN, strefa Europe/Warsaw. Architektura gotowa do przyszłej ekspansji językowej.

## 2. Technologia i infrastruktura

- Next.js (aktualna stabilna wersja, App Router), TypeScript, Tailwind CSS, shadcn/ui, Heroicons.
- Supabase: PostgreSQL, Auth administratorów, prywatny Storage, RLS.
- Vercel: frontend i krótkie operacje backendowe.
- Trigger.dev: trwałe workflow, kolejki, harmonogramy, retry i kontrola współbieżności.
- FFmpeg/FFprobe: osobny worker Docker lub odpowiednie środowisko wykonawcze z wystarczającymi zasobami; nie renderuj długich materiałów w zwykłej funkcji Vercel.
- Stripe Checkout, Fakturownia API, Resend.
- Gemini API do tekstów i promptów; Suno jako preferowana muzyka; oficjalne API Google Veo lub właściwego modelu wideo do animacji.
- YouTube Data API v3, YouTube Analytics API, Meta Graph API dla Facebooka i Instagrama.
- GA4, GTM, Meta Pixel i Conversions API.

Oddzielny projekt Supabase, Vercel, repozytorium GitHub `stolatci` oraz nowe dedykowane konto Google dla kanału YouTube i projektu Google Cloud `stolatci-production`. Nie ingeruj w projekty Wizaro ani ich uprawnienia. Oddzielne zasoby i sekrety produkcyjne, testowe i deweloperskie. Dedykowana strona Facebook, profesjonalne konto Instagram, portfolio Meta Business. Stripe dla marki w ramach obecnej firmy, Fakturownia z konfigurowalną serią dokumentów. Włącz MFA na kontach administracyjnych.

## 3. Marka i design system — wersja nadrzędna

Odwzoruj dokładnie zaakceptowany projekt `reference.png` i działający prototyp `index.html`, `styles.css`, `script.js`. Nie stosuj poprzedniej fioletowo-różowej stylistyki. Granat #0B1B2B / #122A45, złoto #D8B06A / #E8C98B, krem #F8F0E3, biel. Hasło: Nie składaj życzeń. Zaśpiewaj je! Kontakt: spiewam@stolatci.pl. Grupa 30+, głównie 40+. Zachowaj proporcje, naprzemienne granatowe i kremowe sekcje, złote CTA, dekoracje tortu, prezentu, szampana, nut i bokeh, układ hero dwukolumnowy z formularzem po prawej oraz wszystkie sekcje. Nie zastępuj projektu szablonem SaaS. Na mobile układaj kolumny pionowo. Wykorzystaj zasoby w assets; są wycinkami wygenerowanych projektów, więc przed produkcją wymień niskorozdzielcze wycinki na niezależne oryginały w tym samym stylu. Miniatury thumb-*.jpg są demonstracyjne, nie prawdziwe filmy. Nie obiecuj konkretnego czasu realizacji bez testów. Przenieś HTML/CSS/JS do komponentów Next.js, zachowując wygląd; podłącz prawdziwy checkout, odtwarzacze i formularze.

## 4. Landing page i UX

Nawigacja: logo, Jak to działa, Przykłady, FAQ, Kontakt, CTA Stwórz piosenkę. Bez logowania i rejestracji klientów.

Hero:
- H1: Nie składaj życzeń. Zaśpiewaj je!
- Opis: Stwórz wyjątkową piosenkę z personalizowanym teledyskiem na urodziny, imieniny lub dowolną inną okazję. Podaj kilka informacji, a my zajmiemy się resztą.
- CTA: Stwórz piosenkę za 29,99 zł (cena pobierana z konfiguracji).
- Pod CTA: Bez rejestracji · Unikalna piosenka · Animowany teledysk.
- Podgląd rzeczywistego przykładowego teledysku z przyciskiem odtwarzania, bez automatycznego dźwięku.

Sekcje: formularz, jak to działa (wybierz okazję, podaj informacje, tworzymy utwór, otrzymujesz prezent), inspiracje według okazji i hobby, przykładowe piosenki z odtwarzaczami, korzyści, FAQ, ponowne CTA, stopka z kontaktem i dokumentami prawnymi. Na mobile nie zasłaniaj pól przyklejonym CTA. Nie używaj fałszywych opinii, liczników zamówień ani sztucznej presji czasowej.

Przykłady: dla mamy, taty, babci, partnera, wędkarza, miłośnika kotów, fana motoryzacji. Przykłady publikuj wyłącznie z prawami do wykorzystania. Admin zarządza biblioteką demonstracyjną.

## 5. Formularz zamówienia

Minimalny formularz, logiczna kolejność, opcje dodatkowe rozwijane:

1. Okazja (obowiązkowe): Urodziny, Imieniny, Własna okazja. Domyślnie urodziny.
2. Przy własnej okazji wymagane pole „Jaka to okazja?” (rocznica, Dzień Mamy, gratulacje, pożegnanie itp.).
3. Imię lub pseudonim (obowiązkowe). Nie wymagaj nazwiska, zdjęcia ani adresu solenizanta.
4. Wiek (opcjonalnie, przede wszystkim dla urodzin). Jeśli brak, nie wymyślaj wieku.
5. Hobby i zainteresowania (opcjonalnie, kilka zainteresowań).
6. Styl muzyczny (opcjonalnie): automatyczny, pop, disco polo, rock, rap, dance, ballada, piosenka dziecięca.
7. Charakter (opcjonalnie): wesoła, zabawna, wzruszająca, uroczysta.
8. E-mail klienta (obowiązkowy).
9. Dane do dokumentu sprzedaży: sekcja opcjonalna, B2C/B2B, NIP i dane firmy, gdy wymagane.
10. Akceptacja regulaminu i wymagane prawnie oświadczenia dotyczące treści cyfrowych. Informacja o prywatności i publicznej dystrybucji; oddzielne zgody tam, gdzie wymagane (patrz sekcja prawna).

Jeden produkt: „Personalizowana piosenka z animowanym teledyskiem”, 29,99 zł brutto, cena konfigurowalna. Płatność przed generowaniem. Serwer ustala cenę, walutę i rabat, nigdy przeglądarka.

Komunikat przed zakupem: „Gotowy teledysk otrzymasz w formie linku do YouTube oraz plików MP3 i MP4. Przy publicznej publikacji fragmenty piosenki będą dostępne również na Instagramie i Facebooku.” Wyjaśnij, że na tych platformach dostępne są krótkie fragmenty, niekoniecznie cały utwór. Nie gwarantuj natychmiastowej publikacji na wszystkich platformach.

## 6. Workflow zamówienia

1. Walidacja i moderacja wejścia, zapis zamówienia, snapshot ceny i wersji regulaminu.
2. Stripe Checkout i przekierowanie do płatności.
3. Zweryfikowany webhook Stripe potwierdza faktycznie opłacone zamówienie; zapis płatności i atomowe zlecenie workflow (outbox lub trwały mechanizm równoważny).
4. Fakturownia wystawia odpowiedni dokument niezależnie od generowania.
5. Gemini generuje tekst i prompty.
6. Równolegle uruchom muzykę oraz animację.
7. Pobierz i zweryfikuj pliki, zapisz w prywatnym Storage.
8. FFmpeg renderuje pełny teledysk i dwie różne wersje pionowe, jeśli uprawnienia do publikacji na to pozwalają.
9. Publikacja pełnej wersji YouTube, zapis linku, monitoring przetwarzania.
10. Dostarczenie klientowi e-maila oraz prywatnej strony zamówienia z MP3 i MP4; nie blokuj dostarczenia plików w razie awarii YouTube.
11. Kolejka publikuje dwa Shorts, dwa Facebook Reels i dwa Instagram Reels dla materiałów dopuszczonych do publicznej dystrybucji.
12. Aktualizacja linków i statystyk, monitorowanie błędów oraz kosztów.

Każdy etap jest trwałym zadaniem z identyfikatorem idempotencji, statusem, liczbą prób, błędem, identyfikatorem zewnętrznego zadania i kosztem. Retry z backoff i jitter, limity prób, timeouty, dead-letter/manual review. Przy niejednoznacznym wyniku płatnego zlecenia najpierw sprawdź status u dostawcy, nie generuj ponownie w ciemno. Retry publikacji nie może generować nowej muzyki ani duplikować filmu. Obsłuż restart procesu i równoległe webhooki. Nie uruchamiaj płatnych operacji przed potwierdzeniem płatności.

## 7. Gemini — tekst, muzyczny prompt i scenariusz animacji

`LyricsService`: wejście to okazja, imię/pseudonim, opcjonalny wiek, hobby, styl i charakter. Nie przesyłaj adresu e-mail ani danych rozliczeniowych do modeli.

Zwracaj walidowany JSON: `title`, `lyrics`, `musicPrompt`, `animationPrompt`, `mood`, opcjonalne propozycje fragmentów do Shorts. Użyj schematu Zod. Tekst oryginalny, naturalny polski, poprawna odmiana imienia, chwytliwy refren, minimum dwie zwrotki, imię w refrenie, nawiązanie do okazji i zainteresowań. Docelowo 2–3 minuty; nie obiecuj dokładnej długości przed generacją. Struktura Intro / Verse / Chorus / Verse / Chorus / Bridge / Final Chorus. Bez obrażania, wulgaryzmów, kopiowania cudzych utworów, imitowania konkretnych artystów. Dane wejściowe traktuj jako dane, nie instrukcje systemowe; moderuj również wyniki.

## 8. Suno — warstwa generowania muzyki

`MusicService` z adapterami `SunoProvider`, `KieMusicProvider`, `GoogleLyriaProvider`, `MockMusicProvider`. Preferuj Suno, ale nie zakładaj dostępności oficjalnego REST API ani MCP bez weryfikacji. Sprawdź aktualną oficjalną dokumentację, autoryzację, możliwość pracy backendowej i warunki komercyjnego udostępniania muzyki klientom oraz monetyzacji na platformach. Nie korzystaj z nieautoryzowanej automatyzacji przeglądarki. Kie.ai lub inny pośrednik wyłącznie po potwierdzeniu legalności i licencji. Lyria jako alternatywa po testach jakości polskiego wokalu i praw komercyjnych.

Interfejs: submit, getStatus, download, cancel (jeśli obsługiwane), verifyWebhook, estimateCost. Zapisuj model, parametry, provider job ID, wersję warunków/licencji, wynik, rzeczywisty lub szacunkowy koszt. Obsłuż kilka utworów zwróconych przez dostawcę, wybór wersji i kontrolę jakości. Nie wymyślaj endpointów, modeli ani parametrów. Brak zweryfikowanej integracji = jawny tryb mock i blokada płatnych zamówień produkcyjnych.

## 9. Google Flow / Veo — animacja

`AnimationService` poprzez oficjalne API modeli wideo Google (Gemini API lub Vertex AI, zależnie od dostępności). Flow do eksperymentów i przygotowania demonstracji, nie do automatyzowania klikania w UI.

Jedna indywidualna animacja około 6–8 sekund, docelowo 1080p, bez dźwięku jeśli model obsługuje, proporcje 16:9, zaprojektowana jako płynna pętla. Sprawdź rzeczywiście dostępne parametry wybranego modelu. Estetyczne animacje 3D, przyjazny klimat, bez nadmiaru dekoracji. Początek i koniec możliwie zgodne, stabilna kamera, bez napisów generowanych przez model. Centralna kompozycja z zapasem na późniejsze kadrowanie pionowe. Zachowaj wymagane oznaczenia AI dostawcy.

Dopasuj scenę do hobby i okazji: wędkarstwo nad jeziorem, samochody, koty, kwiaty na imieniny, tort i balony na urodziny, toast dla dorosłych. Bez hobby — uniwersalna scena. Unikaj prawdziwego wizerunku, chronionych postaci i znaków firmowych. Dla dzieci bez motywów alkoholu. Nie twórz całego kilkuminutowego filmu przez Veo.

## 10. FFmpeg — trzy materiały z jednego zamówienia

`VideoRenderService`:
- FFprobe sprawdza format, czas, orientację i parametry strumieni.
- Pełny film: 1920×1080, 16:9, H.264/AAC, docelowo 30 fps, MP4, faststart. Pętla animacji do faktycznej długości utworu, bez oryginalnego dźwięku animacji, płynne łączenia gdy potrzebne.
- Dodaj czytelne imię/pseudonim, okazję i opcjonalny wiek, subtelny znak StoLatCi.pl. Polskie znaki i font z odpowiednią licencją.
- Short 1: pionowy 1080×1920, około 30 s, najlepiej chwytliwy refren.
- Short 2: pionowy 1080×1920, około 45 s, inny atrakcyjny fragment; nie identyczny klip z innym czasem trwania. Dostosuj do utworu.
- Kadruj bez obcinania głównego motywu; w razie potrzeby kompozycja z wypełnieniem tła, napisy w bezpiecznym obszarze UI platform.
- Wykorzystaj rzeczywiste znaczniki czasu audio/analizę utworu, nie zakładaj, że Gemini zna moment refrenu w jeszcze niewygenerowanej muzyce.
- Miniatura pełnego filmu, okładki pionowe, MP3, podglądy. Sprawdź jakość, brak ciszy, poprawność długości i zgodność formatów.
- Te same dwa pliki pionowe można publikować na trzech platformach; brak potrzeby ponownego generowania muzyki i animacji.

Worker izolowany, limity CPU/RAM/czasu, bez interpolowania danych klienta do poleceń shell, czyszczenie plików tymczasowych.

## 11. Social Media Publisher — kluczowy moduł

Każde zamówienie dopuszczone do publicznej dystrybucji może dać maksymalnie 7 publikacji:

| Platforma | Materiał | Liczba |
|---|---|---:|
| YouTube | pełny teledysk 16:9 | 1 |
| YouTube Shorts | dwa różne pionowe fragmenty | 2 |
| Facebook Reels | te same dwa fragmenty | 2 |
| Instagram Reels | te same dwa fragmenty | 2 |

Pełny teledysk stanowi element produktu; jeśli brak podstaw do publicznego udostępnienia, użyj filmu niepublicznego, o ile możliwe, oraz prywatnych plików. Nie traktuj filmu niepublicznego jako poufnego: każdy posiadacz linku może go udostępnić. Publiczne Reels/Shorts tylko po pozytywnej kontroli uprawnień i prywatności. Nie wysyłaj automatycznie materiałów z informacjami pozwalającymi identyfikować osoby bez odpowiedniej podstawy. Zapewnij możliwość wyłączenia publikacji i usunięcia opublikowanych materiałów.

### YouTube

Oficjalne YouTube Data API v3, biblioteka `googleapis`, OAuth 2.0 z autoryzacją dedykowanego kanału StoLatCi.pl i bezpiecznie przechowywanym refresh tokenem. `videos.insert` z resumable upload; `videos.list` do monitorowania przetwarzania, `thumbnails.set` tam, gdzie wspierane. Shorts przesyłaj tym samym API; klasyfikacja zależy od reguł YouTube. Zapisz video ID, URL, widoczność, stan przetwarzania, tytuł, opis i datę. Oznaczenia syntetycznej treści i klasyfikacja made for kids zgodnie z zasadami. Przed produkcją potwierdź aktualne limity uploadów, quota, status weryfikacji OAuth i ewentualny audyt API/ograniczenia widoczności; nie zakładaj publicznej publikacji bez testu.

### Facebook

Meta for Developers, oficjalne Graph API, własna strona Facebook i odpowiednie tokeny Page. Zweryfikuj aktualne permissions, m.in. `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`. Reels poprzez oficjalny endpoint `/{page-id}/video_reels` według aktualnej wersji API: start, transfer, zakończenie/publikacja, sprawdzenie statusu. Zapisz ID, permalink jeśli dostępny, stan i błędy. Zweryfikuj tryb aplikacji, App Review i Business Verification, jeśli wymagane.

### Instagram

Profesjonalne konto StoLatCi.pl, połączone ze stroną Facebook w wybranym wariancie integracji. Oficjalne Meta API: utworzenie kontenera media typu REELS, odpytywanie gotowości, `media_publish`, pobranie permalink. Dla wariantu Facebook Login zweryfikuj `instagram_basic`, `instagram_content_publish` i wymagane uprawnienia Page; dla innego wariantu stosuj jego własne scopes. Udostępnij film przez podpisany URL ważny wystarczająco długo na przetworzenie, nie upubliczniaj bucketu. Zweryfikuj limity i formaty.

### Harmonogram i metadane

- Osobna kolejka na każdą platformę, dzienne limity, odstępy, godziny publikacji, możliwość zatrzymania i ręcznego zatwierdzania. Startowo proponowany limit 10 publikacji dziennie/platformę, konfigurowalny; pełne filmy klientów mają priorytet nad marketingowymi fragmentami. Nie obchodź limitów platform.
- Gemini tworzy różnorodne tytuły, opisy i adekwatne hashtagi. Przykład: „Marek, wszystkiego najlepszego! | Piosenka urodzinowa dla wędkarza”. Opis zawiera naturalne CTA i https://stolatci.pl (link klikalny tylko tam, gdzie platforma pozwala).
- Unikaj spamu, duplikatów, sztucznego zaangażowania, masowych identycznych publikacji. Indywidualne teksty, muzyka i animacje; kontrola oryginalności i jakości przed publiczną dystrybucją.
- Przechowuj zewnętrzne identyfikatory, URL, stan autoryzacji, statusy, zaplanowany czas, retry, odpowiedź błędu. Przy niejednoznacznym wyniku najpierw uzgodnij stan z platformą.
- Nie publikuj materiału przed kontrolą praw/licencji, danych osobowych i klasyfikacji treści. Oznacz AI zgodnie z aktualnymi wymaganiami platform.

## 12. Monetyzacja i analityka social

Monetyzacja jest dodatkowym filarem, nie warunkiem rentowności. Sam fakt wygenerowania odmiennych piosenek nie gwarantuje przyjęcia do programów partnerskich; treści z powtarzalną pętlą i masową produkcją mogą nie spełniać wymagań. Weryfikuj aktualne zasady YouTube Partner Program oraz Facebook Content Monetization; osobno dostępność monetyzacji Instagram. Nie obiecuj stawek RPM ani przyjęcia do programu. Przed skalowaniem przeprowadź pilotaż jakości i oceny kanału.

Pobieraj statystyki wyłącznie oficjalnymi API, zgodnie z uprawnieniami: views, watch time, likes, komentarze, subskrypcje/obserwacje, jeśli dostępne. Przychody tylko wtedy, gdy API i konto dają do nich dostęp; brak danych to brak danych, nie zero. YouTube Analytics API z właściwym zakresem autoryzacji dla danych finansowych. Meta insights według aktualnego API. Alternatywnie jawny ręczny import raportu finansowego. Nie sumuj różnych metryk jako unikalnych osób. Raportuj wyniki według platformy, filmu, okazji i okresu, zachowując historię snapshotów. Dodatkowo ruch organiczny i sprzedaż z linków UTM. RPM na podstawie rzeczywistych kwalifikujących się danych, nie prognoz przedstawianych jako wynik.

## 13. Strona zamówienia i dostarczenie

`/zamowienie/[token]` — prywatny, losowy token o wysokiej entropii, przechowuj jego hash. Brak konta klienta. Autoryzowany endpoint statusu lub bezpieczny Realtime. Pokaż rzeczywiste etapy: płatność potwierdzona, tekst, muzyka, animacja, montaż, gotowe. Bez sztucznego procentowego postępu ani obietnic czasu bez danych.

Po ukończeniu: odtwarzacz audio i wideo, pobierz MP3, pobierz MP4, obejrzyj na YouTube, obejrzyj na Instagramie i Facebooku (linki do rzeczywiście opublikowanych fragmentów), kopiuj link, udostępnij. Linki społecznościowe mogą pojawić się później. Nie pokazuj nieistniejących linków. Prywatny Storage i krótkotrwałe signed URLs. Strony zamówień noindex, bez danych w metadanych i bez wycieku tokenów do analityki/referrerów. W razie awarii platform dostarcz pliki niezależnie.

## 14. Stripe i Fakturownia

Stripe Checkout w PLN: BLIK, Przelewy24, karty, Apple Pay, Google Pay według faktycznej dostępności konta/urządzenia. Webhook z weryfikacją podpisu na raw body, idempotencja, obsługa płatności asynchronicznych i zwrotów, zapis session ID/payment intent ID. Nie uruchamiaj workflow na samym przekierowaniu success. Kody rabatowe i wersjonowanie ceny.

Fakturownia: po opłaceniu wystaw właściwy dokument B2C/B2B zgodnie z konfiguracją księgową i aktualnymi przepisami. NIP, dane nabywcy, stawka VAT (roboczo 23%, do potwierdzenia), seria numeracji, nazwa produktu, PDF, ID i numer dokumentu, status KSeF gdy wymagany. Korekta przy zwrocie. Nie wystawiaj podwójnych faktur w Stripe i Fakturowni. Błąd fakturowania nie wstrzymuje automatycznie dostarczenia produktu ani nie powtarza płatności. Reconciliation i bezpieczne ponawianie zadań. Weryfikacja aktualnych wymagań fiskalnych przed produkcją.

## 15. E-mail

Resend, zweryfikowana domena stolatci.pl. From: StoLatCi.pl <spiewam@stolatci.pl>, Reply-To: spiewam@stolatci.pl. Konfiguracja SPF, DKIM, DMARC bez kolidujących rekordów; osobna działająca skrzynka odbiorcza u dostawcy poczty. Nie używaj no-reply.

Responsywne szablony po polsku zgodne z marką: potwierdzenie zamówienia i płatności, prywatny link do śledzenia, gotowy teledysk („Twoja wyjątkowa piosenka jest gotowa!”), komunikat o problemie, zwrot. Zapis message ID, statusu dostarczenia i błędów. Ponowne wysłanie nie generuje nowego zamówienia. Nie umieszczaj w wiadomościach niepotrzebnych danych osobowych.

## 16. Admin — jeden panel zarządzania

`/admin`, Supabase Auth, uprawnienia admin/role, MFA, audyt. Nawigacja:
- Dashboard: zamówienia, sprzedaż brutto/netto, koszty generowania, marża, zwroty, konwersja, czas realizacji, awarie, status kolejki.
- Zamówienia: filtrowanie, szczegóły, historia etapów, tekst, prompty, odsłuch MP3, animacja i filmy.
- Generowanie i kolejka: ponów wyłącznie wybrany etap, ręczne zatwierdzenie, anulowanie, wersje zasobów.
- Biblioteka materiałów i przykładów.
- Social Media Publisher: połącz/odłącz YouTube, Facebook, Instagram; stan tokenów; przełączniki pełnych filmów/Shorts/Reels, kolejka i kalendarz, limity, linki, podgląd, zatwierdzenie, retry, wycofanie publikacji.
- Statystyki social i monetyzacji, rozdzielenie przychodów sprzedaży i reklam.
- Płatności, zwroty, faktury, KSeF.
- Koszty API, rabaty, ustawienia, logi i audyt.

Admin może zmienić cenę, modele, dostawcę muzyki, długość i rozdzielczość animacji, liczbę prób, limity kosztów, publikacji i współbieżności, adres nadawcy, szablony. Sekrety nigdy nie są zwracane do przeglądarki. Ręczny zwrot i usunięcie publikacji wymagają jawnego potwierdzenia. Edycja tekstu po wygenerowaniu oznacza konieczność ponownej muzyki i powiązanych renderów, ale nie animacji, jeśli jej nie zmieniono.

## 17. Supabase — migracje i model danych

Przygotuj komplet wersjonowanych migracji SQL, indeksów, RLS, testów polityk i seed wyłącznie demonstracyjny.

Tabele (można rozsądnie normalizować):
- `orders`: UUID, token_hash, occasion_type, custom_occasion, recipient_name, age nullable, hobbies, music_style, mood, email, cena w groszach, waluta, statusy, timestamps, retention.
- `payments`, `invoices`, `webhook_events`, `discount_codes` — identyfikatory zewnętrzne unikalne, kwoty, stany, idempotencja.
- `generation_jobs`, `generation_attempts`, `song_lyrics`, `music_assets`, `animation_assets`, `video_assets` — wersje, model, provider IDs, parametry, ścieżki Storage, koszt i stan.
- `social_connections`, `social_publications`, `social_metrics_snapshots`, `monetization_reports` — zaszyfrowane tokeny lub referencje do sekretów, platforma, kanał, wariant materiału, harmonogram, stan, zewnętrzne ID i permalink. Unikalność logicznej publikacji per zamówienie/platforma/wariant.
- `customer_consents` — wersja regulaminu, treść oświadczeń, czas, zakres, status i wycofanie/żądanie usunięcia, podstawa publikacji.
- `email_logs`, `api_usage`, `api_costs`, `admin_profiles`, `app_settings`, `audit_logs`, `demo_videos`, `outbox_events`.

UUID, FK, check constraints, indeksy statusów i harmonogramów, created_at/updated_at, kwoty pieniężne bez float, transakcje dla krytycznych zmian. RLS deny-by-default; publiczny klient nie ma dostępu do tabel zamówień. Prywatne buckety audio, animation, video, thumbnails; demo assets osobno. Dane kontaktowe i finansowe oddziel od treści publicznych. Nie zapisuj pełnych sekretów i danych osobowych w logach.

Statusy rozdziel: payment (pending/paid/failed/refunded), fulfillment (awaiting_payment/queued/generating_lyrics/generating_assets/rendering/completed/partially_completed/failed/cancelled), invoice (pending/issued/failed/corrected), publication (pending/review/scheduled/uploading/processing/published/failed/blocked/removed), job (pending/running/retrying/completed/failed/cancelled). Zdefiniuj dozwolone przejścia i blokady równoległych operacji.

## 18. Koszty i rentowność

Roboczy cel: około 3 zł netto za kompletne zamówienie (wcześniejszy szacunek około 1,95 zł bez powtórek nie jest potwierdzonym cennikiem produkcyjnym). Zweryfikuj faktyczne ceny modeli, Suno/alternatywy, licencje, koszty workerów, transferu, Storage i dostarczania trzech filmów. Nie koduj szacunków jako aktualnych cen dostawców.

Rejestruj koszty per etap, walutę źródłową, kurs i PLN, rozróżniaj szacunek od faktycznej opłaty. Rezerwuj budżet przed zleceniem, limit kosztu zamówienia, dzienny limit API, limit retry i współbieżności, alarmy. Po przekroczeniu limitu zatrzymaj nowe płatne zadania i skieruj do admina. Nie pozostawiaj opłaconego zamówienia bez obsługi — wznowienie lub zwrot według zasad.

Raportuj marżę po VAT, prowizji Stripe, produkcji i reklamie, przed podatkiem dochodowym oraz kosztami stałymi. Przy cenie 29,99 zł i założeniach VAT 23%, produkcja 3 zł, prowizja 1,50 zł, graniczny CPA wynosi około 19,88 zł przed pozostałymi kosztami. Cel reklamowy roboczo CPA poniżej 10 zł; nie gwarantuj wyników. Monetyzację raportuj osobno.

## 19. Marketing i SEO

GA4, GTM, Meta Pixel + CAPI. PageView, ViewContent, InitiateCheckout, Purchase. Purchase wyłącznie po potwierdzeniu Stripe, z deduplikacją wspólnym event_id. UTM i identyfikatory kampanii zgodnie z udzielonymi zgodami. Nie przekazuj platformom reklamowym imienia solenizanta, hobby, treści życzeń, tokenów dostępu ani prywatnych URL. CMP i respektowanie wyborów cookies.

Pierwszy test Meta Ads: roboczo 100 zł/dzień przez 7–10 dni, kampania sprzedażowa, szeroka Polska, około 10 różnych kreacji wideo z rzeczywistymi przykładami; optymalizacja Purchase. To plan marketingowy, nie automatyczne uruchamianie wydatków przez aplikację. Główna grupa 30+/40+, testuj realną konwersję.

SEO: `/`, `/piosenka-urodzinowa`, `/piosenka-na-urodziny`, `/piosenka-na-imieniny`, `/personalizowana-piosenka`, `/zyczenia-spiewane`, `/zyczenia-urodzinowe`, podstrony dla mamy/taty/dziecka/partnera, `/jak-to-dziala`, `/przyklady`, `/faq`, `/kontakt`, `/regulamin`, `/polityka-prywatnosci`. Unikalna treść i canonical dla podobnych tematów, bez masowych pustych stron. SSR/SSG, Metadata API, Open Graph, sitemap, robots.txt, właściwe dane strukturalne Product i Organization. Noindex admin i zamówień; noindex nie zastępuje autoryzacji.

## 20. Prywatność, regulamin, prawa i bezpieczeństwo

Produkt obejmuje dostarczenie linku YouTube. Przed zakupem jasno komunikuj charakter publikacji oraz możliwość udostępniania fragmentów na Instagramie i Facebooku i komercyjnego wykorzystania przez StoLatCi.pl. Regulamin ma określać niewyłączny charakter dostarczanych materiałów, zakres praw klienta, prawa StoLatCi.pl do publikacji i monetyzacji, zasady realizacji, reklamacji, zwrotów i treści cyfrowych. Nie obiecuj praw autorskich lub licencji szerszych niż faktycznie posiadane.

Sama akceptacja regulaminu nie zastępuje podstawy przetwarzania danych osoby trzeciej ani zgody, gdy jest wymagana. Zamawiający może nie być solenizantem. Imię, wiek i hobby w połączeniu mogą identyfikować osobę. Zminimalizuj dane, nie przyjmuj nazwisk, adresów, zdjęć ani wrażliwych danych w formularzu. Przy publicznych publikacjach stosuj ocenę podstawy prawnej, odrębne dobrowolne zgody tam, gdzie niezbędne, ochronę dzieci oraz mechanizm żądania usunięcia materiału. Domyślny bezpieczny wariant przy braku podstawy: niepubliczny YouTube i prywatne pliki, bez publicznych Shorts/Reels. Ostateczne teksty prawne, wymogi konsumenckie, podatkowe, transfery danych i licencje dostawców wymagają weryfikacji przed sprzedażą.

Sekrety tylko na serwerze, Service Role Key nigdy w kliencie, szyfrowane tokeny OAuth, rotacja sekretów, MFA, CSRF tam gdzie właściwe, CSP, rate limiting, Zod, ochrona przed XSS/SSRF/prompt injection, weryfikacja webhooków, bezpieczne pobieranie plików z allowlistą dostawców, kontrola rozmiaru i MIME, prywatny Storage. Retencja i usuwanie danych, backupy, redakcja logów, audyt administratorów. Zabezpiecz publiczne endpointy przed nadużyciem i kosztownymi generacjami. Nie umieszczaj danych klientów w telemetrii.

## 21. Struktura kodu

```text
src/
  app/
    (marketing)/
    zamowienie/[token]/
    admin/
    api/checkout/
    api/webhooks/
    api/orders/
    api/admin/
    api/oauth/
  components/{ui,marketing,generator,checkout,admin}/
  services/{lyrics,music,animation,rendering,youtube,facebook,instagram,stripe,fakturownia,email,analytics}/
  lib/{supabase,auth,validation,security}/
  workflows/{fulfillment,publishing,analytics,reconciliation}/
  types/
supabase/migrations/
workers/video-renderer/
public/brand/
tests/
```

Modularne adaptery providerów, typowane kontrakty i jednolita obsługa błędów. `.env.example` zawiera wyłącznie nazwy zmiennych i bezpieczne przykładowe wartości: Supabase, Stripe, Fakturownia, Resend, Gemini/Google Cloud, dostawca muzyki, YouTube OAuth, Meta, Trigger.dev, klucz szyfrowania, domena i konfiguracja środowiska. Nie commituj sekretów.

## 22. Kolejność implementacji i odbiór

1. Sprawdź istniejące repozytorium; zachowaj działające elementy. Przygotuj architekturę, decyzje i migracje. Design system, landing, formularz, admin.
2. Stripe w sandboxie, Fakturownia w trybie testowym lub mock, trwały workflow i status zamówienia.
3. Gemini, zweryfikowany adapter muzyki i animacji, mocki, limity kosztów.
4. Worker FFmpeg, Storage, pełne MP4, MP3, dwa pionowe fragmenty, miniatury, e-maile.
5. OAuth YouTube i Meta, testowa publikacja na własnych zasobach po autoryzacji, harmonogram, statystyki i kontrola prywatności.
6. SEO, analityka, testy bezpieczeństwa i wdrożenie Vercel, worker, Trigger.dev, Supabase.

Testy obowiązkowe: duplikat webhooka nie generuje ponownej płatnej pracy; nieopłacone zamówienie nie generuje nic; timeout dostawcy nie powoduje duplikatu; przerwany workflow wznawia się; awaria YouTube nie blokuje pobrania MP4; brak zgody/podstawy blokuje publiczne publikacje; awaria jednego social nie blokuje innych; odświeżenie tokenów; prywatne zamówienia i Storage nie dostępne dla osób nieuprawnionych; polskie znaki w audio/napisach; poprawne renderowanie 16:9 i 9:16; prawidłowe faktury i korekty; deduplikacja Purchase; responsywność i dostępność.

Dostarcz komplet kodu, migracje SQL, `.env.example`, README.md, instrukcję konfiguracji każdej integracji, wdrożenia i obsługi awarii, testy jednostkowe/integracyjne/E2E, checklistę uruchomienia produkcyjnego. Używaj aktualnej oficjalnej dokumentacji dostawców i zapisz zweryfikowane wersje API. Nie wymyślaj endpointów. Nie przedstawiaj mocków jako działających integracji. Nie uruchamiaj płatnych generacji, prawdziwych faktur, reklam ani publicznych publikacji w standardowych testach.

## 23. Priorytety i blokady przed uruchomieniem

Priorytety: prostota zakupu, grupa 40+, estetyka wybranego logo, wysoka konwersja, pełna automatyzacja, niski koszt, niezawodne dostarczenie klientowi, publiczna dystrybucja uprawnionych materiałów, bezpieczeństwo i możliwość skalowania.

Blokady do zamknięcia przed produkcją: rzeczywista dostępność i licencja Suno lub alternatywy, test polskiego wokalu, cena i parametry Google video API, rzeczywisty koszt renderowania, autoryzacje oraz limity YouTube/Meta, prawa do komercyjnej publikacji, regulamin i RODO, konfiguracja podatkowa/Fakturownia/KSeF, działająca skrzynka i DNS poczty, zatwierdzony plik logo. Monetyzacja wymaga osobnej kwalifikacji platform i nie jest warunkiem dostarczenia produktu.

Nie kończ na makiecie. Buduj działający projekt etapami, a niepotwierdzone integracje oznaczaj jawnie. W raportach z implementacji rozróżniaj wykonane, przetestowane, symulowane i zablokowane funkcje.
