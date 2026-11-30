-- Instagram Reels: the YouTube Short is also published as an Instagram Reel.
-- Uses the same queue table as Facebook (kind = 'instagram'). The consent already
-- covers fragments on Instagram (form text, terms §, privacy policy), so the consent
-- version stays the same.

alter table public.facebook_publications
  drop constraint if exists facebook_publications_kind_check;
alter table public.facebook_publications
  add constraint facebook_publications_kind_check check (kind in ('video', 'reel', 'instagram'));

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
    values (new.id, 'video'), (new.id, 'reel'), (new.id, 'instagram');
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_facebook_publications() from public, anon, authenticated;
