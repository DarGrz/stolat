# LIVE · Życie kaczki — streamer 24/7 na YouTube

Program, który bez przerwy nadaje kaczkę na kanał @StoLatCi — jak koncert, naraz dwie transmisje:

- **poziomą** (1280×720): sam kadr z ogrodu, w rogu „● LIVE · Życie kaczki”, na dole liczba subów, następny cel i „Subskrybuj – każdy próg zmienia historię”,
- **pionową** (1080×1920): u góry logo StoLatCi.pl i „LIVE · Życie kaczki”, w środku film 16:9, pod nim karta progów subskrypcji z paskiem postępu i aktualną liczbą subów, na dole „Subskrybuj i odblokuj kolejny etap”,
- kaczka gra **pętle** bieżącego etapu losowo na zmianę (bez powtórki tej samej pod rząd),
- jeśli etap ma **spacer po ogrodzie** (klipy `WALK`, np. `s000-spacer-1` do miseczki i z powrotem, `s000-spacer-2` w stronę słomy i z powrotem; każdy zaczyna się i kończy w klatce pętli A), gra wszystkie części po kolei jako jeszcze jedną „pętlę” — tylko gdy są wszystkie części,
- po przekroczeniu progu subów raz gra **przejście** (np. znoszenie jajka), a potem pętle nowego etapu. Historia nigdy się nie cofa, nawet gdy subów ubędzie,
- **jedyną interakcją są progi subów** — czatu nie czytamy. Co kilka minut (losowo) kaczka sama robi **reakcję** z bieżącego etapu (kwacze, pije, śpi…), nigdy tę samą dwa razy pod rząd,
- co ok. godzinę **wydarzenie** (Tajemniczy prezent, Nadciąga burza, Ciepłe wysiadywanie): start → pętle → losowe zakończenie (np. RÓŻOWE albo NIEBIESKIE) → powrót. Wydarzenie gra tylko wtedy, gdy są **wszystkie** jego klipy,
- dźwięk to tylko ambient z klipów, bez muzyki — pod klipami leci **ciągły podkład** (dźwięki z pętli bieżącego etapu, sklejone z długimi przenikaniami, plus cichy szum ogrodu), a dźwięk każdego klipu łagodnie wchodzi i wygasa, więc nie słychać, gdzie kończy się jeden filmik i zaczyna drugi.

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

- **klucze transmisji:** obraz poziomy idzie na główny klucz koncertu (`YOUTUBE_STREAM_KEY`), pionowy na pionowy (`YOUTUBE_STREAM_KEY_PION` albo `YOUTUBE_VERTICAL_STREAM_KEY`). Osobne klucze można kiedyś dodać jako `YOUTUBE_DUCK_STREAM_KEY` (poziom) i `YOUTUBE_DUCK_VERTICAL_STREAM_KEY` (pion) — wtedy mają pierwszeństwo,
- **licznik subów:** `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN` z `.env.local`.

Przed przełączeniem zmień w YouTube Studio tytuł i opis obu transmisji (np. „LIVE · Życie kaczki 🦆 Subskrybuj – każdy próg zmienia historię”), a po powrocie do koncertu — z powrotem.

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
  -e YOUTUBE_DUCK_STREAM_KEY=<główny klucz koncertu> -e YOUTUBE_DUCK_VERTICAL_STREAM_KEY=<pionowy klucz koncertu> -e YOUTUBE_CLIENT_ID=... -e YOUTUBE_CLIENT_SECRET=... -e YOUTUBE_REFRESH_TOKEN=... \
  kaczka
docker logs -f kaczka
```

Poziom 720p (2,5 Mb/s) i pion 1080×1920 (4,5 Mb/s), 30 kl/s: kodowanie w trybie `veryfast` zajmuje ok. 2–3 rdzeni (Hetzner CX32). Wysyłanie ok. 7,3 Mb/s, czyli ok. 2,4 TB miesięcznie (limit Hetznera to 20 TB). Po zmianie `story.json` albo `wykluczone.txt` przebuduj obraz (albo podepnij `wykluczone.txt` wolumenem i ustaw `DUCK_EXCLUDE_FILE`).

## Test bez YouTube

```bash
./start-local.sh test
```

Zapisuje 3 minuty do `/tmp/kaczka.flv` (poziom) i `/tmp/kaczka-pion.flv` (pion) — obejrzysz w VLC: symulowany licznik 0 → 380 → 520 → 800 → 1010 (dwa przejścia), reakcje co ok. 15 s i pierwsze wydarzenie po 30 s (jeśli ma komplet klipów). Własny scenariusz:

```bash
DUCK_FAKE_SUBS="0@0,520@30,1400@60,1600@90" ./start-local.sh test
```

(`liczba@sekunda` od startu.)

## Zmienne

| Zmienna | Co to |
| --- | --- |
| `YOUTUBE_DUCK_STREAM_KEY` / `YOUTUBE_DUCK_VERTICAL_STREAM_KEY` | klucze transmisji poziomej i pionowej; `start-local.sh` bierze klucze koncertu, gdy ich nie ma. Można podać tylko jeden |
| `DUCK_OUTPUT` / `DUCK_VERTICAL_OUTPUT` | zamiast YouTube: inny adres RTMP albo plik `.flv` (do testów) |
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
| `DUCK_TRIM_END` | ile sekund uciąć z końca pętli i reakcji (domyślnie 0 = cały klip; 0,5 ucina przenikanie w pierwszą klatkę, przez które kaczka „dwoi się”, kosztem małego przeskoku) |
| `DUCK_BED_VOLUME` | głośność ciągłego podkładu z pętli (domyślnie 0,6; 0 = bez podkładu) |
| `DUCK_NOISE_VOLUME` | głośność cichego szumu ogrodu pod spodem (domyślnie 0,012; 0 = bez szumu) |
| `DUCK_BITRATE`, `DUCK_VERTICAL_BITRATE`, `DUCK_PRESET` | jakość kodowania (domyślnie poziom 2500k, pion 4500k, veryfast) |

## Jak to działa

- Dla każdej transmisji jeden FFmpeg trzyma połączenie z YouTube i tylko kopiuje strumień. Dla każdego klipu krótki FFmpeg koduje naraz oba obrazy (poziomy i pionowy) do tych strumieni, a znaczniki czasu ciągną się dalej, więc YouTube widzi jedną nieprzerwaną transmisję (tak samo jak w koncercie).
- Plansza (SVG → PNG, sharp) jest rysowana od nowa tylko wtedy, gdy coś się na niej zmienia: licznik, etap, wydarzenie.
- Osiągnięty próg i etap na ekranie są zapisywane w `stan-kaczki.json` (zapis przez plik tymczasowy, więc awaria nie zostawi połowy pliku). Po restarcie streamer wraca do zapisanego etapu bez ponownego przejścia.
- Gdy połączenie z YouTube padnie, streamer łączy się ponownie, za każdym razem odczekując dłużej (do 60 s).
