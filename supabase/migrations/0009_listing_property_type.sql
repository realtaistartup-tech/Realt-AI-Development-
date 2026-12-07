-- Realt AI Work: what kind of home each listing is, so a client who asks for
-- a house is not shown apartments. Empty (null) for homes saved before this.
alter table public.broker_listings
  add column if not exists property_type text
  check (property_type in ('house', 'apartment', 'townhouse'));
