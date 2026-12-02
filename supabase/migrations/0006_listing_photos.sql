-- Realt AI Work — photos for the agencies' homes. A home can have several
-- photos; the first one is the cover shown in the decision report. Safe to
-- re-run (idempotent).
alter table public.broker_listings add column if not exists photos text[] not null default '{}';
alter table public.broker_listings drop column if exists image_url;

-- Public bucket: listing photos are meant to be seen, like on any listing
-- site. Only the server (secret key) can upload or delete; there are no
-- storage policies that let a browser write here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
