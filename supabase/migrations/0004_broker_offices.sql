-- Realt AI Work — estate agencies that pay for the service. Each signs in
-- with its name, town and an access code we hand out. Only a SHA-256 hash of
-- the code is stored. Safe to re-run (idempotent).
create table if not exists public.broker_offices (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  code_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists broker_offices_code_hash_idx on public.broker_offices (code_hash);
create unique index if not exists broker_offices_name_city_idx on public.broker_offices (lower(name), lower(city));

-- RLS on with no policies: only the server's secret key can read or write.
alter table public.broker_offices enable row level security;
