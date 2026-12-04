# Koncert Życzeń — streamer 24/7 na YouTube

Program, który bez przerwy nadaje transmisję na żywo na kanał YouTube StoLatCi.pl:

- najpierw grają **nowe filmy klientów** (jeszcze nie grane), od najstarszego dostarczonego,
- gdy kolejka jest pusta — **losowy starszy film**, nigdy jeden z ostatnio granych,
- przed każdą piosenką 5-sekundowa plansza „Za chwilę zagramy · Dla Zosi · z okazji…”,
- na filmie nakładka: „NA ŻYWO”, „Zamów piosenkę na stolatci.pl — zagra tutaj za kilka minut” i „Teraz gra”.

Filmy wybiera strona (`/api/concert/next`). Grają tylko gotowe filmy, które są publiczne na YouTube i mają zgodę klienta na publikację (albo zrobił je admin). W panelu **Admin → Koncert** widać, czy streamer nadaje, co gra, kolejkę i historię. Można też pominąć piosenkę albo zdjąć film z koncertu („Nie graj”).

## Raz, przed pierwszym uruchomieniem

1. **Supabase** → SQL Editor → uruchom `supabase/migrations/0013_concert.sql`.
2. **Vercel** → Settings → Environment Variables → dodaj `CONCERT_TOKEN` (długi losowy ciąg, np. `openssl rand -hex 32`) i zrób redeploy.
3. **YouTube Studio** → Utwórz → Transmisja na żywo. Pierwsze włączenie transmisji na kanale może potrwać do 24 h. Potem w zakładce „Transmisja” (stream):
   - skopiuj **klucz transmisji** (to jest `YOUTUBE_STREAM_KEY`),
   - ustaw tytuł, np. „Koncert Życzeń StoLatCi.pl — piosenki na żywo 24/7”, opis z linkiem do strony i kategorię „Muzyka”,
   - włącz „Automatyczne rozpoczynanie” i „Automatyczne zatrzymywanie” wyłącz — wtedy po restarcie streamera transmisja wraca sama,
   - ustaw opóźnienie na „Normalne”, a DVR może zostać włączony.

## Uruchomienie na VPS (zalecane: Hetzner CX22, ok. 4 € / mies.)

Na serwerze z Ubuntu i Dockerem:

```bash
git clone <repo> stolatci && cd stolatci/workers/concert-streamer
docker build -t koncert .
docker run -d --name koncert --restart unless-stopped \
  -e CONCERT_TOKEN=... -e YOUTUBE_STREAM_KEY=... \
  koncert
docker logs -f koncert
```

Wystarczą 2 vCPU: kodowanie 720p 30 kl/s w trybie `veryfast` zajmuje mniej więcej jeden rdzeń. Transfer to ok. 2,7 Mb/s wysyłania, czyli ok. 900 GB miesięcznie. W Hetznerze limit to 20 TB, więc mieści się w cenie.

Aktualizacja po zmianach w kodzie: `git pull && docker build -t koncert . && docker rm -f koncert && docker run ...` (to samo polecenie co wyżej).

## Uruchomienie na laptopie

Potrzebne są Node 22 i FFmpeg (`brew install ffmpeg`). Laptop nie może usypiać, a internet musi stale wysyłać ok. 3 Mb/s.

```bash
cd workers/concert-streamer
npm install
CONCERT_TOKEN=... YOUTUBE_STREAM_KEY=... npm start
```

Ctrl+C kończy transmisję. YouTube po kilku minutach bez sygnału zamyka transmisję, a przy następnym starcie otwiera ją znowu (przy „Automatycznym rozpoczynaniu”).

## Zmienne

| Zmienna | Co to |
| --- | --- |
| `CONCERT_TOKEN` | ten sam ciąg co w Vercel; bez niego strona nie wyda piosenek |
| `YOUTUBE_STREAM_KEY` | klucz transmisji z YouTube Studio |
| `YOUTUBE_VERTICAL_STREAM_KEY` | opcjonalnie: klucz drugiej transmisji, pionowej (telefony). U góry „NA ŻYWO”, pod tym cały film 16:9, na dole reklama. Ok. 2× więcej wysyłania |
| `CONCERT_VERTICAL_OUTPUT` | zamiast YouTube dla pionu: inny adres RTMP albo plik `.flv` (do testów) |
| `CONCERT_PRICE` | cena w reklamie pionu, domyślnie „29,99 zł” |
| `CONCERT_API` | adres strony, domyślnie `https://stolatci.pl` |
| `CONCERT_OUTPUT` | zamiast YouTube: inny adres RTMP albo plik `.flv` (do testów) |
| `CONCERT_IDLE_SECONDS` | ile trwa plansza „Za chwilę kolejne piosenki”, gdy nie ma czego grać (domyślnie 30) |

## Test bez YouTube i bez strony

```bash
CONCERT_TEST_FILES=/sciezka/film1.mp4,/sciezka/film2.mp4 CONCERT_OUTPUT=/tmp/koncert.flv \
CONCERT_MAX_SONGS=2 CONCERT_CLIP_SECONDS=8 npm start
```

Zapisuje dwie piosenki (plansza i 8 s filmu) do pliku, który można obejrzeć w VLC.

## Jak to działa

- Jeden proces FFmpeg trzyma połączenie z YouTube i tylko kopiuje strumień. Dla każdej planszy i filmu krótki FFmpeg koduje obraz z nakładką do tego strumienia, a znaczniki czasu ciągną się dalej, więc YouTube widzi jedną nieprzerwaną transmisję.
- Następna piosenka jest pobierana i przygotowywana, kiedy gra obecna, więc między piosenkami nie ma przerwy.
- Co 5 s streamer wysyła stronie sygnał z tym, co gra. Panel admina pokazuje „Nadaje”, jeśli sygnał przyszedł w ciągu ostatnich 30 s. Przycisk „Pomiń piosenkę” przerywa film w ciągu kilku sekund.
- Gdy połączenie z YouTube padnie, streamer łączy się ponownie, za każdym razem odczekując dłużej (do 60 s). Gdy strona jest niedostępna, pokazuje planszę przerwy i próbuje ponownie.
- Nakładki są rysowane jako SVG → PNG (sharp), bo FFmpeg z dystrybucji nie zawsze ma `drawtext`.
- Pliki 16:9 filmów w koncercie nie są kasowane po 10 dniach (regulamin i polityka prywatności to opisują). Kasowane są dopiero po zdjęciu filmu z koncertu albo z publikacji.
