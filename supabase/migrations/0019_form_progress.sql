-- How far visitors get in the order form (7 steps): who started it, the furthest step reached,
-- and whether the order was sent. Only step numbers and the visit's source, never what was typed.
create table if not exists public.form_progress (
  id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ip text,
  user_agent text,
  source text,
  medium text,
  campaign text,
  landing text,
  furthest_step smallint not null default 0,
  submitted_at timestamptz,
  order_id uuid
);

create index if not exists form_progress_created_at on public.form_progress (created_at desc);

alter table public.form_progress enable row level security;
grant all privileges on public.form_progress to service_role;
