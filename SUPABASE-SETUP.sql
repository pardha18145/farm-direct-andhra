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
  verified boolean not null default false,
  hide_phone boolean not null default false,
  created_at timestamptz not null default now()
);

-- 1b. Verified badge (Step 1, 2026-11-29): a farm is "verified" only
-- when the pilot team sets this directly in Supabase after meeting /
-- calling the farmer. Default false — no farm is verified yet, and the
-- app never writes this column, so a farmer cannot verify themselves.
-- Safe to re-run on the existing project (adds the column if missing).
alter table public.farms
  add column if not exists verified boolean not null default false;

-- 1c. Hide-my-number privacy flag: when true, the app never shows the
-- farm's phone number to buyers and renders no Call button — WhatsApp
-- is the only contact. The number stays on the row (WhatsApp links and
-- the admin's sold-out/edit sender verification need it). Default
-- false = number shown, exactly as before. Safe to re-run.
alter table public.farms
  add column if not exists hide_phone boolean not null default false;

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

-- 3. Row Level Security — pilot rules: anyone can READ, anyone can POST
-- (insert a new farm / listing). NOBODY using the public app can UPDATE
-- or DELETE an existing row.
--
-- *** SECURITY FIX 2026-11-29 (competitor sold-out bug) ***
-- Before this fix, the anon role had UPDATE + DELETE grants and
-- "updatable/deletable by anyone" policies, and the farm page showed
-- public "Sold out" / "Back on sale" / "Remove" buttons — so any
-- visitor, including a competitor, could mark another farmer's crop
-- sold out, put it back on sale, or delete the listing entirely.
-- The fix, end to end:
--   (a) the app no longer renders any availability toggle, edit or
--       delete control on public views, and the client data layer no
--       longer has update/delete functions at all;
--   (b) below, the UPDATE/DELETE grants are REVOKED and the old
--       update/delete policies are DROPPED (and NOT recreated), so
--       even a hand-crafted PostgREST PATCH/DELETE with the public
--       anon key is refused. Reads (SELECT) and posting (INSERT) keep
--       working exactly as before.
--   Availability changes now happen only two ways: a listing is
--   "available today" for its day, or the farm's owner asks on
--   WhatsApp and the pilot admin edits the row in the Supabase
--   dashboard (the dashboard uses the service role, which bypasses
--   RLS, so admin edits keep working). A real ownership check
--   (phone OTP login) can loosen this later.
-- This file is idempotent: run the whole file again in the SQL Editor
-- to apply the tightening to the live pilot project.
--
-- *** EARLIER FIX 2026-11-29 (app wiring build) ***
-- The first run of this file created the tables + policies but the app
-- still got "42501 permission denied for table farms" from PostgREST:
-- RLS policies alone are not enough — the anon / authenticated roles
-- also need table GRANTs. That is why the SELECT/INSERT grants below
-- exist; UPDATE/DELETE are deliberately NOT granted any more.
grant select, insert on public.farms to anon, authenticated;
grant select, insert on public.listings to anon, authenticated;
revoke update, delete on public.farms from anon, authenticated;
revoke update, delete on public.listings from anon, authenticated;

alter table public.farms enable row level security;
alter table public.listings enable row level security;

drop policy if exists "farms readable by anyone" on public.farms;
create policy "farms readable by anyone" on public.farms
  for select using (true);

drop policy if exists "farms insertable by anyone" on public.farms;
create policy "farms insertable by anyone" on public.farms
  for insert with check (true);

-- SECURITY FIX 2026-11-29: the old "updatable by anyone" and
-- "deletable by anyone" policies are dropped here and deliberately NOT
-- recreated. With no UPDATE/DELETE policy (and no UPDATE/DELETE grant
-- above), RLS denies every public update/delete on both tables.
drop policy if exists "farms updatable by anyone" on public.farms;
drop policy if exists "farms deletable by anyone" on public.farms;
drop policy if exists "listings updatable by anyone" on public.listings;
drop policy if exists "listings deletable by anyone" on public.listings;

drop policy if exists "listings readable by anyone" on public.listings;
create policy "listings readable by anyone" on public.listings
  for select using (true);

drop policy if exists "listings insertable by anyone" on public.listings;
create policy "listings insertable by anyone" on public.listings
  for insert with check (true);

-- 3b. Visits table — the anonymous visit counter (2026-11-30).
-- One row per site load, nothing else: no cookies, no names, no
-- locations, no device info — the app only ever counts the rows.
-- Anon may INSERT (record a visit) and SELECT (read the total);
-- UPDATE/DELETE are revoked and have no policies, exactly like the
-- farms/listings tightening above. Safe to re-run.
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

grant select, insert on public.visits to anon, authenticated;
revoke update, delete on public.visits from anon, authenticated;

alter table public.visits enable row level security;

drop policy if exists "visits readable by anyone" on public.visits;
create policy "visits readable by anyone" on public.visits
  for select using (true);

drop policy if exists "visits insertable by anyone" on public.visits;
create policy "visits insertable by anyone" on public.visits
  for insert with check (true);

drop policy if exists "visits updatable by anyone" on public.visits;
drop policy if exists "visits deletable by anyone" on public.visits;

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

-- 3c. Price corrections — crowd correction of market prices (2026-12-09).
-- A buyer who spots a wrong price reports the price they actually saw,
-- optionally with a photo of the market board. ONE report changes
-- NOTHING on the board: the app only flags a correction "ready for
-- review" when 3 different reporters agree on the same price for the
-- same listing (a report with a photo counts as 2), and even then the
-- price only changes when the admin verifies it and edits the listing
-- by hand in Supabase — exactly like sold-out / edit / delete. The app
-- never updates a price itself, and there is no public update/delete
-- on this table either (same anon SELECT + INSERT only rule as
-- farms/listings/visits). reporter_id is a random per-browser id
-- stored in localStorage — never a name or phone number. Safe to re-run.
-- NOTE: until this section is run, the app's correction sheet falls
-- back to sending the correction on WhatsApp to the admin instead.
create table if not exists public.price_corrections (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  farm_id uuid not null references public.farms (id) on delete cascade,
  crop_en text not null,
  reported_price numeric not null,
  photo_url text,
  status text not null default 'pending',
  reporter_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists price_corrections_listing_id_idx on public.price_corrections (listing_id);
create index if not exists price_corrections_status_idx on public.price_corrections (status);

grant select, insert on public.price_corrections to anon, authenticated;
revoke update, delete on public.price_corrections from anon, authenticated;

alter table public.price_corrections enable row level security;

drop policy if exists "price_corrections readable by anyone" on public.price_corrections;
create policy "price_corrections readable by anyone" on public.price_corrections
  for select using (true);

drop policy if exists "price_corrections insertable by anyone" on public.price_corrections;
create policy "price_corrections insertable by anyone" on public.price_corrections
  for insert with check (true);

drop policy if exists "price_corrections updatable by anyone" on public.price_corrections;
drop policy if exists "price_corrections deletable by anyone" on public.price_corrections;

-- 3d. Buyer-corrected mark on listings (2026-12-09): set BY HAND by the
-- admin in the Table Editor when a crowd-reported price is verified and
-- applied — the app only READS these columns, never writes them.
-- corrected_by_buyers = true shows a small "buyer-corrected" mark with
-- the date on that price row. Safe to re-run.
alter table public.listings
  add column if not exists corrected_by_buyers boolean not null default false;
alter table public.listings
  add column if not exists corrected_at timestamptz;

-- 5. What the app needs from Supabase Settings > API (anon key only, never service_role in the app):
--    SUPABASE_URL = https://mohyqghhnaujjgsjkmtg.supabase.co
--    SUPABASE_ANON_KEY = <anon / publishable key from Settings > API>
-- Photo upload flow: compress on phone -> upload to storage bucket farm-photos
--   -> public URL stored in farms.photo_url / listings.photo_url -> buyers read it from the listings query.
