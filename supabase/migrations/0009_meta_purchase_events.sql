create table if not exists public.meta_purchase_events (
  order_id uuid primary key references public.orders(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.meta_purchase_events enable row level security;
grant all privileges on public.meta_purchase_events to service_role;
