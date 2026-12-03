-- Realt AI Work — decision reports an agency shares with its client through
-- a link. The link's id is a random UUID, so it can't be guessed; the report
-- stops opening after expires_at. Only the server (secret key) reads or
-- writes this table. Safe to re-run (idempotent).
create table if not exists public.shared_reports (
  id uuid primary key default gen_random_uuid(),
  office_id text not null,
  office_name text not null,
  report jsonb not null,
  context jsonb not null default '{}',
  locale text not null default 'sv',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create index if not exists shared_reports_office_idx on public.shared_reports (office_id, created_at desc);
create index if not exists shared_reports_expires_idx on public.shared_reports (expires_at);

alter table public.shared_reports enable row level security;
