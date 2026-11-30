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

Nowe miniatury i animacje przedstawiają kompozycje bez postaci: na urodziny tort, róże, balony i świece, na inne okazje odpowiednio dobrane dekoracje. Układ zmienia się między zamówieniami. Na kremowym tle dominuje bordowa, kaligrafowana dedykacja z okazją, numerem urodzin i nadawcą (jeśli podano). Każda kartka, zarówno pozioma, jak i pionowa, zawiera też krótkie życzenia dopasowane do okazji. W animacji poruszają się dekoracje, a napis pozostaje nieruchomy ponad strefą karaoke. Zmiana nie regeneruje wcześniej zapisanych grafik ani nie zmienia wokalu.

- **Strona główna**: responsywna kompozycja z grafikami WebP. Przycisk w sekcji powitalnej prowadzi do formularza bezpośrednio pod nią. Imię odbiorcy wpisuje się ręcznie; formularz wymaga adresu e-mail i zgód przed płatnością.
- **Checkout / Webhook Stripe / Fakturownia / Gemini / Muzyka / Veo / FFmpeg / Social Publisher**: przygotowane kontrakty API, walidacja serwerowa, hashowanie tokenów, idempotencja webhooków i tryb `mock` do czasu konfiguracji kluczy produkcyjnych w `.env.local`.
Po renderowaniu zamówienia worker zapisuje również pierwsze 30 sekund utworu jako osobny plik MP3. Klient może odtworzyć fragment na prywatnej stronie zamówienia; link w wiadomości o gotowym utworze prowadzi do tego odtwarzacza. Odsłuch nie zmienia zasad zwrotów.

Wybór okazji jest opcjonalny. Gdy klient jej nie poda, zamówienie jest zapisywane jako `custom` bez nazwy okazji, a piosenka i kartka zawierają uniwersalne życzenia.
