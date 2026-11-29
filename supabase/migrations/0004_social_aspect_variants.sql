-- Allow 4:5 (IG/FB Feed) and 1:1 (Square) variants in video_assets
alter table public.video_assets
  drop constraint if exists video_assets_variant_check;

alter table public.video_assets
  add constraint video_assets_variant_check
  check (variant in (
    'full_16_9',
    'short_1_9_16',
    'short_2_9_16',
    'feed_4_5',
    'square_1_1',
    'mp3',
    'thumbnail'
  ));
