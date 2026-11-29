# Stolatci.pl — specyfikacja wdrożeniowa

Polecenie dla agenta IDE: przeanalizuj istniejący kod, zachowaj aktualny stack, wygląd, płatności i funkcje. Wdroż poniższy proces jako rozszerzenie aplikacji, bez przepisywania działających modułów. Nie zakładaj konkretnego dostawcy Suno: dopasuj adapter do faktycznie używanego API. Najpierw sprawdź istniejące schematy bazy i konfigurację. Wykonaj migracje niedestrukcyjne, testy oraz dokumentację zmiennych środowiskowych. Nie zapisuj kluczy w repozytorium.

## Decyzje produktowe
- Jeden gatunek: polski folk-pop biesiadny, akordeon, skrzypce, gitara akustyczna, bas i nowoczesna perkusja.
- Każdy utwór zaczyna się śpiewanym refrenem, z imieniem i frazą „Sto lat”. Bez długiego wstępu.
- Docelowy czas 2:00–2:45, tempo 115–125 BPM.
- Wszystkie zaakceptowane zamówienia publikowane publicznie na YouTube. Przed zakupem jasno informuj o publicznej publikacji i uzyskaj zgodę na publikowane imię oraz inne treści. Nie publikuj danych kontaktowych, nazwisk ani prywatnych informacji bez odpowiedniej podstawy. Nie wymagaj od klienta ręcznego publikowania.
- Jednolity styl marki, różne teksty, melodie, wokale i obrazy.
- Obsługa operatora w maksymalnie 3 kliknięciach: 1. Rozpocznij produkcję, 2. Zatwierdź wybrany utwór i zleć render, 3. Zatwierdź film i opublikuj (mail automatycznie). Jeżeli istnieje tryb automatyczny, nie omijaj kontroli jakości i zgody na publikację.

## Pliki
- 01-lyrics.md — prompt i reguły tekstów
- 02-suno.md — styl, integracja i kontrola audio
- 03-video.md — render, grafiki i miniatury
- 04-workflow.md — kolejka, publikacja, baza, mail i bezpieczeństwo
- 05-tests.md — kryteria odbioru
- assets/email-reference.png — makieta wizualna maila (nie gotowy HTML)

## Kolejność wdrożenia
Adapter tekstów → adapter Suno → kontrola audio → renderer → YouTube → e-mail → panel i testy E2E. Integracje uruchamiaj najpierw w środowisku testowym bez rzeczywistej publicznej publikacji. W produkcji każde zaakceptowane zamówienie jest publiczne.
