-- Every visit to the site (its first page), for the admin "Odwiedziny" tab: where people come
-- from, the same data an order keeps in `visitor`. Written only by the server.

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ip text,
  user_agent text,
  source text not null,
  medium text,
  campaign text,
  referrer text,
  landing text,
  search text
);

create index if not exists visits_created_at on public.visits (created_at desc);

alter table public.visits enable row level security;
grant all privileges on public.visits to service_role;
