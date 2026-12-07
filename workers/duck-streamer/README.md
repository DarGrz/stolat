# LIVE · Życie kaczki — streamer 24/7 na YouTube

Program, który bez przerwy nadaje pionową transmisję (1080×1920) z kaczką na kanał @StoLatCi:

- u góry logo StoLatCi.pl i „LIVE · Życie kaczki”, w środku film 16:9, pod nim karta progów subskrypcji z paskiem postępu i aktualną liczbą subów, na dole „Subskrybuj i odblokuj kolejny etap” i „Wirtualna historia generowana przez AI”,
- kaczka gra **pętle** bieżącego etapu losowo na zmianę (bez powtórki tej samej pod rząd),
- po przekroczeniu progu subów raz gra **przejście** (np. znoszenie jajka), a potem pętle nowego etapu. Historia nigdy się nie cofa, nawet gdy subów ubędzie,
- **jedyną interakcją są progi subów** — czatu nie czytamy. Co kilka minut (losowo) kaczka sama robi **reakcję** z bieżącego etapu (kwacze, pije, śpi…), nigdy tę samą dwa razy pod rząd,
- co ok. godzinę **wydarzenie** (Tajemniczy prezent, Nadciąga burza, Ciepłe wysiadywanie): start → pętle → losowe zakończenie (np. RÓŻOWE albo NIEBIESKIE) → powrót. Wydarzenie gra tylko wtedy, gdy są **wszystkie** jego klipy,
- dźwięk to tylko ambient z klipów, bez muzyki.

**Wszystko lokalnie:** klipy, logo i stan są na dysku maszyny, która nadaje. Nic nie idzie przez stronę, Vercel, Supabase ani Railway. Z internetu streamer bierze tylko licznik subów z YouTube Data API (istniejący OAuth projektu, 1 jednostka na minutę = ok. 1 440 z 10 000 dziennie).

Klipy i progi pochodzą z `scripts/live-kaczka/story.ts` (opis w `HISTORIA.md`, generowanie w `make-realne.ts`). Streamer gra klip tylko wtedy, gdy istnieje plik `<id>.mp4` i klipu nie ma w `wykluczone.txt`. Każda pętla, przejście i reakcja zaczyna się i kończy tą samą klatką, więc streamer skleja je bez przenikania.

Kaczka i Koncert Życzeń nadają **na zmianę**: uruchamiaj jeden streamer naraz.

## Pliki

| Plik | Co to |
| --- | --- |
| `story.json` | progi i lista klipów — kopia z `story.ts`. Po każdej zmianie `story.ts`: `npm run story` (albo `node export-story.mjs /ścieżka/do/story.ts`) |
| `wykluczone.txt` | klipy, których nie grać, choć plik istnieje (np. złe domknięcie). Czytany co minutę |
| `stan-kaczki.json` | tworzony przez streamer: osiągnięty próg, etap na ekranie, liczba subów, co gra, braki i ostrzeżenia, historia zdarzeń. Podgląd: `cat stan-kaczki.json` |
| `logo.png` | logo StoLatCi.pl do nakładki |

## Gdy brakuje klipów

- Próg osiągnięty, a klipów jego etapu nie ma → kaczka zostaje na starych pętlach, w logu i w `stan-kaczki.json` (`missingStage`) jest komunikat. Gdy dograsz pliki do folderu z klipami, streamer sam je zauważy (w ciągu minuty) i zagra przejście.
- Do następnego progu zostało ok. 30% drogi, a jego klipów nie ma → ostrzeżenie w logu i w `stan-kaczki.json` (`warning`) z poleceniem, które je generuje:
  `npx tsx --env-file=.env.local scripts/live-kaczka/make-realne.ts runda glowny <próg> <próg>`.

## Klucze — te same co w koncercie

Kaczka używa tych samych danych co streamer Koncertu Życzeń (nadają na zmianę, nigdy naraz):

- **klucz transmisji:** pionowy klucz koncertu (`YOUTUBE_STREAM_KEY_PION` albo `YOUTUBE_VERTICAL_STREAM_KEY`), a gdy go nie ma — główny `YOUTUBE_STREAM_KEY`. Kaczka jest pionowa, więc pasuje do pionowej transmisji. Osobny klucz można kiedyś dodać jako `YOUTUBE_DUCK_STREAM_KEY` — wtedy ma pierwszeństwo,
- **licznik subów:** `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN` z `.env.local`.

Przed przełączeniem zmień w YouTube Studio tytuł i opis transmisji na tym kluczu (np. „LIVE · Życie kaczki 🦆 Subskrybuj – każdy próg zmienia historię”), a po powrocie do koncertu — z powrotem.

Póki aplikacja OAuth jest w Google w trybie testowym, token wygasa co 7 dni — wtedy licznik stoi (w logu „OAuth YouTube: … token wygasł?”), a transmisja gra dalej. Nowy token: `node scripts/youtube-auth.mjs`.

## Uruchomienie na laptopie

Potrzebne są Node 22+ i FFmpeg (`brew install ffmpeg`).

```bash
cd workers/duck-streamer
./start-local.sh
```

Klucze bierze z `.env.local` projektu (te same co koncert; wypisuje tylko, który klucz wybrał), klipy z `scripts/live-kaczka/out-realne/`. Najpierw zatrzymaj koncert. Ctrl+C kończy transmisję. Laptop nie może usypiać, a internet musi stale wysyłać ok. 5 Mb/s.

## Uruchomienie na VPS

Klipy nie są w obrazie Dockera: wgrywasz je na serwer raz (i potem tylko nowe) i podpinasz jako `/clips`. Stan trzyma wolumen `/data`.

```bash
# z laptopa, z katalogu projektu: tylko gotowe klipy (bez *-surowy.mp4)
rsync -av --include='*.mp4' --exclude='*-surowy.mp4' --exclude='*' scripts/live-kaczka/out-realne/ serwer:/srv/kaczka-klipy/

# na serwerze
cd stolatci/workers/duck-streamer
docker build -t kaczka .
docker run -d --name kaczka --restart unless-stopped \
  -v /srv/kaczka-klipy:/clips:ro -v /srv/kaczka-dane:/data \
  -e YOUTUBE_DUCK_STREAM_KEY=<pionowy klucz koncertu> -e YOUTUBE_CLIENT_ID=... -e YOUTUBE_CLIENT_SECRET=... -e YOUTUBE_REFRESH_TOKEN=... \
  kaczka
docker logs -f kaczka
```

Pion 1080×1920, 30 kl/s, 4,5 Mb/s: kodowanie w trybie `veryfast` zajmuje ok. 1,5–2 rdzeni (Hetzner CX22 wystarczy, gdy koncert w tym czasie nie nadaje). Wysyłanie ok. 4,7 Mb/s, czyli ok. 1,5 TB miesięcznie (limit Hetznera to 20 TB). Po zmianie `story.json` albo `wykluczone.txt` przebuduj obraz (albo podepnij `wykluczone.txt` wolumenem i ustaw `DUCK_EXCLUDE_FILE`).

## Test bez YouTube

```bash
./start-local.sh test
```

Zapisuje 3 minuty do `/tmp/kaczka.flv` (obejrzysz w VLC): symulowany licznik 0 → 380 → 520 → 800 → 1010 (dwa przejścia), reakcje co ok. 15 s i pierwsze wydarzenie po 30 s (jeśli ma komplet klipów). Własny scenariusz:

```bash
DUCK_FAKE_SUBS="0@0,520@30,1400@60,1600@90" ./start-local.sh test
```

(`liczba@sekunda` od startu.)

## Zmienne

| Zmienna | Co to |
| --- | --- |
| `YOUTUBE_DUCK_STREAM_KEY` | klucz transmisji; `start-local.sh` bierze pionowy (albo główny) klucz koncertu, gdy tej zmiennej nie ma |
| `DUCK_OUTPUT` | zamiast YouTube: inny adres RTMP albo plik `.flv` (do testów) |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN` | OAuth projektu do licznika subów (te same co w produkcji) |
| `DUCK_CHANNEL_HANDLE` / `DUCK_CHANNEL_ID` | kanał do licznika, domyślnie `@StoLatCi` |
| `DUCK_CLIPS_DIR` | folder z klipami, domyślnie `scripts/live-kaczka/out-realne` (w Dockerze `/clips`) |
| `DUCK_STATE_FILE` | plik stanu, domyślnie `stan-kaczki.json` (w Dockerze `/data/stan-kaczki.json`) |
| `DUCK_EXCLUDE_FILE`, `DUCK_EXCLUDE` | lista wykluczonych klipów (plik, domyślnie `wykluczone.txt`) i dodatkowe id po przecinku |
| `DUCK_SUBS_SECONDS` | co ile sekund czytać licznik (domyślnie 60) |
| `DUCK_REACTION_EVERY_MINUTES` | średnio co ile minut reakcja (domyślnie 3, losowo 0,6–1,4×; 0 = bez reakcji) |
| `DUCK_EVENT_EVERY_MINUTES` | średnio co ile minut wydarzenie (domyślnie 60) |
| `DUCK_EVENT_MINUTES` | długość każdego wydarzenia (domyślnie z HISTORIA.md: prezent 15, burza 30, wysiadywanie 20) |
| `DUCK_WARN_SHARE` | od jakiej części drogi do progu ostrzegać o brakujących klipach (domyślnie 0,7) |
| `DUCK_BITRATE`, `DUCK_PRESET` | jakość kodowania (domyślnie 4500k, veryfast) |

## Jak to działa

- Jeden FFmpeg trzyma połączenie z YouTube i tylko kopiuje strumień. Dla każdego klipu krótki FFmpeg koduje klip z planszą do tego strumienia, a znaczniki czasu ciągną się dalej, więc YouTube widzi jedną nieprzerwaną transmisję (tak samo jak w koncercie).
- Plansza (SVG → PNG, sharp) jest rysowana od nowa tylko wtedy, gdy coś się na niej zmienia: licznik, etap, wydarzenie.
- Osiągnięty próg i etap na ekranie są zapisywane w `stan-kaczki.json` (zapis przez plik tymczasowy, więc awaria nie zostawi połowy pliku). Po restarcie streamer wraca do zapisanego etapu bez ponownego przejścia.
- Gdy połączenie z YouTube padnie, streamer łączy się ponownie, za każdym razem odczekując dłużej (do 60 s).
