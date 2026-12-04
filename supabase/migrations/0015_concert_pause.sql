-- "Koncert życzeń": the admin can pause the stream (a break card plays, the queue waits).
alter table public.concert_control add column if not exists paused_at timestamptz;
