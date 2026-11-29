-- 10-day retention & automatic cleanup of intermediate/rendered media files
-- Keeps order metadata, invoice records, and YouTube links intact.

alter table public.orders
  add column if not exists delivered_at timestamptz,
  add column if not exists assets_purged_at timestamptz;

alter table public.music_assets
  add column if not exists purged_at timestamptz;

alter table public.animation_assets
  add column if not exists purged_at timestamptz;

alter table public.video_assets
  add column if not exists purged_at timestamptz;

create index if not exists idx_orders_asset_purge
  on public.orders (delivered_at)
  where fulfillment_status = 'completed' and assets_purged_at is null;

create or replace function public.find_orders_eligible_for_asset_purge()
returns table (order_id uuid)
language sql
security definer
as $$
  select o.id
  from public.orders o
  where o.fulfillment_status = 'completed'
    and o.assets_purged_at is null
    and o.delivered_at is not null
    and o.delivered_at < now() - interval '10 days'
    and (
      not exists (
        select 1
        from public.social_publications sp
        where sp.order_id = o.id
          and sp.platform = 'youtube'
          and sp.status in ('pending', 'review', 'scheduled', 'uploading', 'processing')
      )
    );
$$;
