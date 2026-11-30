alter table public.orders
  add column if not exists facebook_consent_version text;

create table if not exists public.facebook_publications (
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('video', 'reel')),
  state text not null default 'pending'
    check (state in ('pending', 'uploading', 'submitted', 'failed', 'needs_review')),
  video_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (order_id, kind)
);

alter table public.facebook_publications enable row level security;
grant all privileges on public.facebook_publications to service_role;

create or replace function public.enqueue_facebook_publications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.facebook_consent_version = 'facebook-full-video-2026-11-30-v1'
     and new.allow_public_distribution then
    insert into public.facebook_publications (order_id, kind)
    values (new.id, 'video'), (new.id, 'reel');
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_facebook_publications() from public, anon, authenticated;
drop trigger if exists enqueue_facebook_publications on public.orders;
create trigger enqueue_facebook_publications
  after insert on public.orders
  for each row execute function public.enqueue_facebook_publications();

create or replace function public.pending_facebook_publications(p_limit integer)
returns table (order_id uuid, kind text)
language sql
security invoker
set search_path = ''
as $$
  select f.order_id, f.kind
  from public.facebook_publications f
  join public.orders o on o.id = f.order_id
  join public.productions p on p.order_id = f.order_id
  where f.state = 'pending'
    and o.payment_status = 'paid'
    and o.allow_public_distribution
    and o.facebook_consent_version = 'facebook-full-video-2026-11-30-v1'
    and p.state in ('video_review', 'youtube_uploading', 'youtube_processing', 'published', 'email_sending', 'completed')
    and p.parameters_json -> 'assets' ->> (case when f.kind = 'video' then 'video16x9' else 'short9x16' end) is not null
  order by f.created_at, f.kind
  limit greatest(0, least(p_limit, 50));
$$;

revoke all on function public.pending_facebook_publications(integer) from public, anon, authenticated;
grant execute on function public.pending_facebook_publications(integer) to service_role;
