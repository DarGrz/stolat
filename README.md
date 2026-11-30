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

Nowe miniatury teledysków i kartki korzystają ze wspólnej palety strony: kremowe tło, bordo i drobne złote akcenty. Prompty przewidują osobne miejsce na imię i podpis, również w pionowych klipach. Zmiana stylu nie regeneruje wcześniej zapisanych grafik.

- **Strona główna**: responsywna kompozycja z grafikami WebP. Przycisk w sekcji powitalnej prowadzi do formularza bezpośrednio pod nią. Imię odbiorcy wpisuje się ręcznie; formularz wymaga adresu e-mail i zgód przed płatnością.
- **Checkout / Webhook Stripe / Fakturownia / Gemini / Muzyka / Veo / FFmpeg / Social Publisher**: przygotowane kontrakty API, walidacja serwerowa, hashowanie tokenów, idempotencja webhooków i tryb `mock` do czasu konfiguracji kluczy produkcyjnych w `.env.local`.
