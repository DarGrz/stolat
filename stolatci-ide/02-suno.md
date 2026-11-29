# Suno — stały styl i kontrola audio

## STYLE (angielski)
Upbeat Polish folk-pop with festive traditional folk influences, melodic accordion, expressive violin and fiddle, acoustic guitar, warm bass, modern pop drums and handclaps. 120 BPM, major key. Start immediately with the sung chorus and lead vocals. Cold vocal opening, no instrumental introduction. Vocals begin within the first two seconds. Catchy birthday chorus featuring the recipient's name and "Sto lat". Crystal-clear Polish pronunciation, warm expressive vocals, joyful group backing vocals, memorable melodic hooks, nostalgic yet modern sound, festive family-friendly atmosphere, polished studio production, energetic final chorus, clean decisive ending.

## EXCLUDE STYLES
Instrumental intro, long intro, slow buildup, long instrumental breaks, long outro, spoken introduction, techno, EDM, trap, rap, heavy metal, sad ballad, excessive autotune, robotic vocals.

## Losowość aranżacji
Wokal męski 40%, żeński 40%, duet 20%; tempo 115–125 BPM; dominanta akordeon lub skrzypce. Zastąp 120 BPM w stałym promptcie wybraną wartością; dopisz jedną cechę wokalu i dominantę. Nie zmieniaj gatunku. Jeżeli użytkownik podał preferencję wokalu, ma pierwszeństwo.

## Adapter API
Nie zakładaj istnienia oficjalnego publicznego API Suno ani konkretnych nazw pól. Zweryfikuj dokumentację faktycznie używanego dostawcy, uprawnienia i komercyjną licencję do publikacji oraz sprzedaży. Adapter wewnętrzny: submit({lyrics,title,style,excludeStyles,requestId}), getStatus(jobId), fetchTracks(jobId). Mapuj pola tylko według dokumentacji; jeśli brak excludeStyles, użyj pozytywnych instrukcji w style. Zapisz ID zadania, status, koszty i metadane. Podpisane webhooki jeśli wspierane, inaczej polling z backoff. Nie wysyłaj niepotrzebnych danych klienta. Zapisz pliki audio w trwałym storage, nie polegaj na wygasających URL.

## Kontrola jakości
- Wokal w pierwszych 2 sekundach jako cel; sprawdź ASR z timestampami lub odsłuch operatora. Detekcja ciszy nie jest detekcją śpiewu.
- Pierwsze słowa odpowiadają refrenowi, zawierają imię i „Sto lat”.
- Czas 120–165 s jako cel; poza zakresem ręczna akceptacja lub ponowienie.
- Brak długich przerw, błędów wymowy imienia, urwanych słów, trzasków i przesterowania.
- Jeśli dostawca zwróci dwa warianty, zaprezentuj oba operatorowi, automatycznie wskaż lepszy według QC.
- Nie wycinaj automatycznie śpiewu; bezpieczne usunięcie instrumentalnego wstępu tylko po potwierdzeniu początku refrenu i kontroli cięcia. Domyślnie regeneruj nieudany wariant, maks. 2 razy z limitem kosztów.
- Suno nie gwarantuje realizacji stylu, długości ani startu wokalu. Nie publikuj wadliwego wyniku automatycznie.
