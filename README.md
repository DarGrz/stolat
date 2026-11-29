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

- **UI / Landing / Formularz / Podstrony SEO i prawne**: zaimplementowane z grafikami wysokiej rozdzielczości (`1376×768`) oraz wektorowym logo SVG.
- **Checkout / Webhook Stripe / Fakturownia / Gemini / Muzyka / Veo / FFmpeg / Social Publisher**: przygotowane kontrakty API, walidacja serwerowa, hashowanie tokenów, idempotencja webhooków i tryb `mock` do czasu konfiguracji kluczy produkcyjnych w `.env.local`.
