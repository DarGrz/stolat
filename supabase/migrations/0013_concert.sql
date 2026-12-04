-- "Koncert życzeń": the 24/7 YouTube live stream of published films.
-- concert_plays: every film the streamer started (the queue plays films never played yet).
-- concert_excluded: films the admin took off the concert (withdrawn, a complaint, a bad film).
-- concert_control: one row; the admin's "skip", the streamer's heartbeat and what it plays now.
-- Written only by the server.

create table if not exists public.concert_plays (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  source text not null check (source in ('queue', 'random')),
  started_at timestamptz not null default now()
);
create index if not exists concert_plays_started_at on public.concert_plays (started_at desc);
create index if not exists concert_plays_order on public.concert_plays (order_id);

create table if not exists public.concert_excluded (
  order_id uuid primary key references public.orders(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.concert_control (
  id integer primary key default 1 check (id = 1),
  skip_requested_at timestamptz,
  heartbeat_at timestamptz,
  playing_order_id uuid,
  playing_since timestamptz
);
insert into public.concert_control (id) values (1) on conflict (id) do nothing;

alter table public.concert_plays enable row level security;
alter table public.concert_excluded enable row level security;
alter table public.concert_control enable row level security;
grant all privileges on public.concert_plays to service_role;
grant all privileges on public.concert_excluded to service_role;
grant all privileges on public.concert_control to service_role;
