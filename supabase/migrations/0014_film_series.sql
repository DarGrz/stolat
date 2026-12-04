-- "Seria filmów": admin films planned ahead (e.g. the most popular names), started by the
-- production runner at their time, one at a time and never ahead of a customer's order.
-- Written only by the server.

create table if not exists public.film_series_items (
  id uuid primary key default gen_random_uuid(),
  recipient_name text not null,
  occasion text not null default 'urodziny' check (occasion in ('urodziny', 'imieniny')),
  scheduled_for timestamptz not null,
  order_id uuid references public.orders(id) on delete set null,
  started_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists film_series_items_due on public.film_series_items (scheduled_for) where started_at is null;

alter table public.film_series_items enable row level security;
grant all privileges on public.film_series_items to service_role;
