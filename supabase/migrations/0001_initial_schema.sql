-- StoLatCi.pl initial PostgreSQL / Supabase schema
-- All monetary amounts stored as integer grosze (no floats).
-- RLS enabled deny-by-default on all customer/admin tables.

create extension if not exists "pgcrypto";

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  occasion_type text not null check (occasion_type in ('urodziny', 'imieniny', 'custom')),
  custom_occasion text,
  recipient_name text not null,
  age integer check (age is null or (age >= 1 and age <= 120)),
  hobbies text,
  music_style text not null default 'auto',
  mood text not null default 'wesola',
  email text not null,
  amount_grosze integer not null check (amount_grosze > 0),
  currency text not null default 'PLN' check (currency = 'PLN'),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  fulfillment_status text not null default 'awaiting_payment'
    check (fulfillment_status in (
      'awaiting_payment', 'queued', 'generating_lyrics', 'generating_assets',
      'rendering', 'completed', 'partially_completed', 'failed', 'cancelled'
    )),
  invoice_status text not null default 'pending'
    check (invoice_status in ('pending', 'issued', 'failed', 'corrected')),
  allow_public_distribution boolean not null default false,
  terms_version text not null,
  retention_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_statuses
  on public.orders (payment_status, fulfillment_status, created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  stripe_session_id text unique,
  stripe_payment_intent_id text unique,
  amount_grosze integer not null check (amount_grosze >= 0),
  currency text not null default 'PLN',
  status text not null check (status in ('pending', 'paid', 'failed', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  fakturownia_id text unique,
  invoice_number text,
  buyer_type text not null check (buyer_type in ('b2c', 'b2b')),
  buyer_name text,
  buyer_nip text,
  vat_rate integer not null default 23,
  status text not null default 'pending'
    check (status in ('pending', 'issued', 'failed', 'corrected')),
  pdf_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id text not null,
  event_type text not null,
  processed_at timestamptz not null default now(),
  unique (provider, external_event_id)
);

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  percent_off integer check (percent_off is null or (percent_off > 0 and percent_off <= 100)),
  amount_off_grosze integer check (amount_off_grosze is null or amount_off_grosze > 0),
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  stage text not null check (stage in ('lyrics', 'music', 'animation', 'render', 'publish')),
  idempotency_key text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'retrying', 'completed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  external_job_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.song_lyrics (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  version integer not null default 1,
  title text not null,
  lyrics text not null,
  music_prompt text not null,
  animation_prompt text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.music_assets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_job_id text,
  storage_path text,
  duration_seconds integer,
  cost_grosze integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.animation_assets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_job_id text,
  storage_path text,
  duration_seconds integer,
  cost_grosze integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.video_assets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant text not null check (variant in ('full_16_9', 'short_1_9_16', 'short_2_9_16', 'mp3', 'thumbnail')),
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('youtube', 'facebook', 'instagram')),
  account_label text not null,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.social_publications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'youtube_shorts', 'facebook_reels', 'instagram_reels')),
  variant text not null check (variant in ('full_16_9', 'short_1_9_16', 'short_2_9_16')),
  status text not null default 'pending'
    check (status in ('pending', 'review', 'scheduled', 'uploading', 'processing', 'published', 'failed', 'blocked', 'removed')),
  scheduled_at timestamptz,
  external_id text,
  permalink text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, platform, variant)
);

create table if not exists public.customer_consents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  terms_version text not null,
  digital_content_consent boolean not null,
  public_distribution_consent boolean not null default false,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  aggregate_type text not null,
  aggregate_id uuid not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.demo_videos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  occasion_label text not null,
  thumbnail_path text not null,
  video_path text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Enable RLS deny-by-default on all tables
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.webhook_events enable row level security;
alter table public.discount_codes enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.song_lyrics enable row level security;
alter table public.music_assets enable row level security;
alter table public.animation_assets enable row level security;
alter table public.video_assets enable row level security;
alter table public.social_connections enable row level security;
alter table public.social_publications enable row level security;
alter table public.customer_consents enable row level security;
alter table public.outbox_events enable row level security;
alter table public.demo_videos enable row level security;

-- Public read-only access strictly for active demo_videos
create policy "Public can view active demo videos"
  on public.demo_videos for select
  using (active = true);
