-- Log of the admin panel: logins (and failed ones), changes and downloads, who, when, from where.
-- Written only by the server (service role); read in the panel's "Dziennik" tab. Also counts
-- failed logins per IP for the login limit (one count for every server instance).
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- The admin's e-mail, or the e-mail typed in for a failed login.
  admin_email text,
  kind text not null check (kind in ('login', 'login_failed', 'logout', 'change', 'download', 'security')),
  -- What was done, e.g. "POST /api/admin/orders/<hash>/action" or "redo".
  action text not null,
  -- What it was done to, e.g. the order's token hash or a config id.
  target text,
  details jsonb,
  ip text,
  country text,
  user_agent text
);

create index if not exists admin_audit_created_at_idx on public.admin_audit (created_at desc);
create index if not exists admin_audit_failed_ip_idx on public.admin_audit (ip, created_at desc) where kind = 'login_failed';

alter table public.admin_audit enable row level security;
grant all privileges on public.admin_audit to service_role;

-- The customer's e-mail after the order: corrected by the customer on the order page or by an
-- admin (email_corrected wins over email and is never overwritten by the production's saves),
-- the history of changes, the payer's e-mail from the payment (card, Google/Apple Pay) and a
-- bounce of our e-mail reported by the mail provider.
alter table public.orders
  add column if not exists email_corrected text,
  add column if not exists email_changes jsonb,
  add column if not exists payer_email text,
  add column if not exists email_bounced_at timestamptz,
  add column if not exists email_bounce_reason text;
