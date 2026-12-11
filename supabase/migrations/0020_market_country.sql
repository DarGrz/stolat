-- Country of each order and visit (sales outside Poland, e.g. Poles living in Germany) and
-- the VAT recorded once the payment is complete. Every new column is nullable: old orders
-- keep working and an unknown country stays NULL (never PL by default).
-- Written only by the server, in its own update after the order is saved, so a missing
-- column never stops an order or a payment.

alter table public.orders
  -- Country of the IP address (Vercel's geolocation), its source and when it was read.
  add column if not exists ip_country text check (ip_country ~ '^[A-Z]{2}$'),
  add column if not exists ip_country_source text,
  -- Country named in the campaign's utm_campaign ("stolatci_de_pl" -> DE): the market the ad
  -- was aimed at, never proof of where the customer lives.
  add column if not exists campaign_country text check (campaign_country ~ '^[A-Z]{2}$'),
  -- From the payment (Stripe or PayU): country that issued the card, billing address country,
  -- country of the bank account or wallet, the operator and the method. Never card numbers.
  add column if not exists card_country text check (card_country ~ '^[A-Z]{2}$'),
  add column if not exists billing_country text check (billing_country ~ '^[A-Z]{2}$'),
  add column if not exists payment_country text check (payment_country ~ '^[A-Z]{2}$'),
  add column if not exists payment_provider text check (payment_provider in ('stripe', 'payu')),
  add column if not exists payment_method text,
  add column if not exists paid_at timestamptz,
  -- Where the customer most likely lives, how sure that is, and the pieces of evidence.
  add column if not exists customer_country text check (customer_country ~ '^[A-Z]{2}$'),
  add column if not exists country_verification_status text
    check (country_verification_status in ('potwierdzony', 'jedno_zrodlo', 'do_weryfikacji', 'nieustalony')),
  add column if not exists country_evidence jsonb,
  add column if not exists country_detected_at timestamptz,
  -- VAT of the sale, written once when the payment completes (only while a VAT mode is
  -- switched on in the admin panel) and never recalculated. Amounts in grosze, like amount_grosze;
  -- the currency is the order's own `currency` column.
  add column if not exists vat_country text check (vat_country ~ '^[A-Z]{2}$'),
  add column if not exists vat_rate numeric(5, 2) check (vat_rate is null or (vat_rate >= 0 and vat_rate < 100)),
  add column if not exists vat_amount integer check (vat_amount is null or vat_amount >= 0),
  add column if not exists net_amount integer check (net_amount is null or net_amount >= 0),
  add column if not exists gross_amount integer check (gross_amount is null or gross_amount >= 0),
  add column if not exists tax_scheme text check (tax_scheme in ('PL', 'OSS')),
  add column if not exists vat_recorded_at timestamptz;

comment on column public.orders.vat_amount is 'VAT in grosze, recorded at payment; never recalculated.';
comment on column public.orders.net_amount is 'Net amount in grosze, recorded at payment.';
comment on column public.orders.gross_amount is 'Gross amount in grosze actually paid, recorded at payment.';
comment on column public.orders.customer_country is 'Best evidence of the consumer''s country; NULL when unknown. Not the VAT country.';

create index if not exists orders_customer_country_created
  on public.orders (customer_country, created_at desc);
create index if not exists orders_paid_at on public.orders (paid_at desc) where paid_at is not null;

alter table public.visits
  add column if not exists ip_country text check (ip_country ~ '^[A-Z]{2}$'),
  add column if not exists country_source text,
  add column if not exists campaign_country text check (campaign_country ~ '^[A-Z]{2}$');
