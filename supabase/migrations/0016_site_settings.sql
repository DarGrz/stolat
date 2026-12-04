-- Site switches set in the admin panel, e.g. whether the order form offers the concert option
-- ("concert_option": the paid "Koncert Życzeń" option open, paused = grey, hidden).
-- Written only by the server.
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
grant all privileges on public.site_settings to service_role;
