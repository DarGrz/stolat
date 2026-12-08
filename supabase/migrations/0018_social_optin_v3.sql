-- Consent version 'social-optin-2026-12-08-v3' (the optional "udostępnij w mediach społecznościowych"
-- tick, from 2026-12-08) allows the same places as v2: Facebook, Instagram and TikTok. 0017 only knew
-- v1 and v2, so v3 orders got no publication rows and nothing went to Facebook, Instagram or TikTok.
-- Piosenki dnia go to Facebook only as a vertical Reel, so their horizontal 'video' row is never
-- returned as pending (the application skips it too).

create or replace function public.enqueue_facebook_publications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.allow_public_distribution
     and new.facebook_consent_version in ('facebook-full-video-2026-11-30-v1', 'social-tiktok-2026-12-07-v2', 'social-optin-2026-12-08-v3') then
    insert into public.facebook_publications (order_id, kind)
    values (new.id, 'video'), (new.id, 'reel'), (new.id, 'instagram');
    if new.facebook_consent_version in ('social-tiktok-2026-12-07-v2', 'social-optin-2026-12-08-v3') then
      insert into public.facebook_publications (order_id, kind) values (new.id, 'tiktok');
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_facebook_publications() from public, anon, authenticated;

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
    and (o.facebook_consent_version in ('social-tiktok-2026-12-07-v2', 'social-optin-2026-12-08-v3')
      or (f.kind <> 'tiktok' and o.facebook_consent_version = 'facebook-full-video-2026-11-30-v1'))
    and not (f.kind = 'video' and p.parameters_json -> 'freeSong' -> 'daily' is not null)
    and p.state in ('video_review', 'youtube_uploading', 'youtube_processing', 'published', 'email_sending', 'completed')
    and p.parameters_json -> 'assets' ->> (case when f.kind = 'video' then 'video16x9' else 'short9x16' end) is not null
  order by f.created_at, f.kind
  limit greatest(0, least(p_limit, 50));
$$;

revoke all on function public.pending_facebook_publications(integer) from public, anon, authenticated;
grant execute on function public.pending_facebook_publications(integer) to service_role;

-- Backfill: v3 orders created before this migration have no rows yet.
insert into public.facebook_publications (order_id, kind)
select o.id, k.kind
from public.orders o
cross join (values ('video'), ('reel'), ('instagram'), ('tiktok')) as k(kind)
where o.allow_public_distribution
  and o.facebook_consent_version = 'social-optin-2026-12-08-v3'
on conflict (order_id, kind) do nothing;
