-- Farm Direct Andhra — Supabase setup (pilot)
-- Project: farm-direct-andhra
-- URL: https://mohyqghhnaujjgsjkmtg.supabase.co
-- Region: Mumbai (ap-south-1), Free tier
-- Run this in Supabase Dashboard > SQL Editor > New query, then Run.
-- The database password is held by Pardha only; do not paste it in chat or in this file.

-- 1. Farms table
create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  village text,
  district text,
  lat double precision,
  lng double precision,
  photo_url text,
  created_at timestamptz not null default now()
);

-- 2. Listings table (one row per crop a farm is selling)
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  product_en text not null,
  product_te text,
  price numeric not null,
  unit text not null default 'kg',
  photo_url text,
  available_today boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists listings_farm_id_idx on public.listings (farm_id);
create index if not exists listings_product_en_idx on public.listings (product_en);
create index if not exists listings_available_idx on public.listings (available_today);

-- 3. Row Level Security — pilot rules: anyone can read, anyone can post.
-- Tighten this later (e.g. phone OTP auth) before a public launch.
--
-- *** FIX ADDED 2026-11-29 (app wiring build) ***
-- The first run of this file created the tables + policies but the app
-- still got "42501 permission denied for table farms" from PostgREST:
-- RLS policies alone are not enough — the anon / authenticated roles
-- also need table GRANTs. Run this whole file again (it is idempotent),
-- or just the GRANT + DELETE-policy block below, in the SQL Editor.
grant select, insert, update, delete on public.farms to anon, authenticated;
grant select, insert, update, delete on public.listings to anon, authenticated;

alter table public.farms enable row level security;
alter table public.listings enable row level security;

drop policy if exists "farms readable by anyone" on public.farms;
create policy "farms readable by anyone" on public.farms
  for select using (true);

drop policy if exists "farms insertable by anyone" on public.farms;
create policy "farms insertable by anyone" on public.farms
  for insert with check (true);

drop policy if exists "farms updatable by anyone" on public.farms;
create policy "farms updatable by anyone" on public.farms
  for update using (true) with check (true);

drop policy if exists "listings readable by anyone" on public.listings;
create policy "listings readable by anyone" on public.listings
  for select using (true);

drop policy if exists "listings insertable by anyone" on public.listings;
create policy "listings insertable by anyone" on public.listings
  for insert with check (true);

drop policy if exists "listings updatable by anyone" on public.listings;
create policy "listings updatable by anyone" on public.listings
  for update using (true) with check (true);

drop policy if exists "farms deletable by anyone" on public.farms;
create policy "farms deletable by anyone" on public.farms
  for delete using (true);

drop policy if exists "listings deletable by anyone" on public.listings;
create policy "listings deletable by anyone" on public.listings
  for delete using (true);

-- 4. Storage bucket for farm / produce photos
insert into storage.buckets (id, name, public)
values ('farm-photos', 'farm-photos', true)
on conflict (id) do nothing;

-- Storage policies: anyone can view photos, anyone can upload (pilot only).
drop policy if exists "farm-photos readable by anyone" on storage.objects;
create policy "farm-photos readable by anyone" on storage.objects
  for select using (bucket_id = 'farm-photos');

drop policy if exists "farm-photos uploadable by anyone" on storage.objects;
create policy "farm-photos uploadable by anyone" on storage.objects
  for insert with check (bucket_id = 'farm-photos');

drop policy if exists "farm-photos updatable by anyone" on storage.objects;
create policy "farm-photos updatable by anyone" on storage.objects
  for update using (bucket_id = 'farm-photos') with check (bucket_id = 'farm-photos');

-- 5. What the app needs from Supabase Settings > API (anon key only, never service_role in the app):
--    SUPABASE_URL = https://mohyqghhnaujjgsjkmtg.supabase.co
--    SUPABASE_ANON_KEY = <anon / publishable key from Settings > API>
-- Photo upload flow: compress on phone -> upload to storage bucket farm-photos
--   -> public URL stored in farms.photo_url / listings.photo_url -> buyers read it from the listings query.
