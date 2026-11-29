-- Non-destructive production workflow tables (productions, tracks, jobs, email_events)
-- Matches existing public.orders table and RLS deny-by-default policy.

alter table public.orders
  add column if not exists preferred_name_form text,
  add column if not exists vocal_preference text check (vocal_preference is null or vocal_preference in ('auto', 'male', 'female', 'duet')),
  add column if not exists consent_version text,
  add column if not exists consent_at timestamptz;

create table if not exists public.productions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  prompt_version text not null default 'v2-folkpop',
  seed text not null,
  parameters_json jsonb not null default '{}'::jsonb,
  title text,
  lyrics text,
  theme text,
  rhyme_scheme text,
  syllables integer,
  validation_json jsonb,
  state text not null default 'paid'
    check (state in (
      'paid', 'queued', 'lyrics_generating', 'lyrics_ready',
      'audio_generating', 'audio_review', 'video_rendering', 'video_review',
      'youtube_uploading', 'youtube_processing', 'published',
      'email_sending', 'completed', 'failed', 'retry_scheduled',
      'cancelled', 'consent_required', 'email_failed'
    )),
  selected_track_id uuid,
  video_key text,
  thumbnail_key text,
  youtube_video_id text,
  youtube_url text,
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id)
);

create index if not exists idx_productions_state_updated
  on public.productions (state, updated_at desc);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.productions(id) on delete cascade,
  provider text not null,
  provider_job_id text not null,
  provider_track_id text,
  audio_key text,
  audio_url text,
  duration integer,
  qc_json jsonb,
  is_selected boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_tracks_production
  on public.tracks (production_id, created_at asc);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.productions(id) on delete cascade,
  type text not null check (type in ('lyrics', 'audio', 'render', 'youtube', 'email')),
  idempotency_key text not null unique,
  state text not null default 'pending'
    check (state in ('pending', 'running', 'retrying', 'completed', 'failed', 'dead_letter', 'cancelled')),
  attempts integer not null default 0,
  lease_until timestamptz,
  next_attempt_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_jobs_pending
  on public.jobs (state, next_attempt_at);

create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.productions(id) on delete cascade,
  template_version text not null default 'v2-navy-gold',
  provider_message_id text,
  status text not null check (status in ('pending', 'sent', 'failed')),
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.productions enable row level security;
alter table public.tracks enable row level security;
alter table public.jobs enable row level security;
alter table public.email_events enable row level security;
