-- Realt AI Work — each agency's own homes for sale. An agency only ever sees
-- and changes its own rows: the server filters every query on office_id, and
-- RLS (on, with no policies) keeps the table closed to everything except the
-- server's secret key. Safe to re-run (idempotent).
create table if not exists public.broker_listings (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.broker_offices (id) on delete cascade,
  title text not null,
  address text not null,
  -- District or part of town, e.g. "Södermalm". Optional.
  area text not null default '',
  city text not null,
  latitude double precision,
  longitude double precision,
  -- Asking price in SEK.
  price bigint not null check (price > 0),
  bedrooms smallint not null check (bedrooms >= 0),
  bathrooms smallint not null check (bathrooms >= 0),
  area_sqm numeric(7, 1) not null check (area_sqm > 0),
  year_built smallint,
  amenities text[] not null default '{}',
  lifestyle_tags text[] not null default '{}',
  description text not null default '',
  image_url text,
  listing_url text,
  -- Hidden homes stay saved but are left out of the agency's matching.
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists broker_listings_office_idx on public.broker_listings (office_id, created_at desc);

alter table public.broker_listings enable row level security;
