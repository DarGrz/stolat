# Teledysk i miniatura

## Kierunek wizualny
Eleganckie, ciepłe obrazy urodzinowe, spójne z aktualną stroną. Bordo, krem, złoto, subtelne kwiaty. Nie infantylizuj. Motyw dobieraj z biblioteki: tort i świeczki, kwiaty, eleganckie balony i konfetti, słoneczna łąka i piękne krajobrazy. Wyklucz alkohol dla dzieci. Wykorzystuj wyłącznie materiały z prawami do komercyjnego użycia, własne lub wygenerowane.

## Pierwszy kadr
Od czasu 0:00 czytelne imię i „Sto lat” lub „Sto lat, [imię]!”. Bez intro logo, czarnego ekranu i czekania na muzykę. Film zaczyna się z audio. Nie umieszczaj nazwiska ani danych prywatnych. Logo małe i niezasłaniające tekstu.

## Render
- 1920x1080, 16:9, 30 fps, MP4 H.264 yuv420p, AAC 48 kHz, faststart.
- Długość dokładnie zgodna z audio. Render FFmpeg w kolejce, nie w żądaniu HTTP.
- 8–14 scen jako domyślny punkt wyjścia, zmiany co 8–15 s, delikatny zoom/pan, przejścia 0,5–0,8 s. Dopasuj do faktycznego czasu utworu; nie stosuj migotania.
- Teksty na ekranie: imię, krótkie życzenia, opcjonalnie fragment refrenu wyłącznie po potwierdzeniu zgodności z audio. Nie wyświetlaj niezsynchronizowanego karaoke.
- Wysoki kontrast, margines bezpieczny 8%, poprawne polskie znaki, font z licencją.
- Przekazuj tekst do renderera jako dane, nie interpoluj go w polecenia shell. Uruchamiaj proces przez argumenty tablicowe. Ogranicz czas, pamięć i rozmiar plików.
- Weryfikacja ffprobe: kodeki, rozdzielczość, długość, obecność audio i video; kontrola pierwszego kadru, końcówki i zgodności audio.

## Miniatura YouTube
1280x720, JPG/PNG, czytelna na telefonie. Duży napis „Sto lat, [imię]!”, maksymalnie 1–2 linie, tort lub kwiaty, ciepłe światło. Generuj tło bez napisów i nakładaj tekst programowo. Nie używaj fałszywych przycisków odtwarzania na miniaturze YouTube; przycisk może być na grafice w mailu. Twórz różne kompozycje, nie tylko podmieniaj imię. Limit rozmiaru sprawdź w aktualnej dokumentacji YouTube.
