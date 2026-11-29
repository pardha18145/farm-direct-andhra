# Farm Direct Andhra — static site for farm.vertonow.in

A middleman-free marketplace: Andhra Pradesh farmers post their farm,
GPS location, produce photos and prices; buyers find them on a
Snapchat-style map, in stories, or by searching a crop, then call or
visit the farmer directly. Telugu-first UI. No payment, no delivery,
no commission.

This is a **fully static site** — there is no server. The browser talks
directly to Supabase with the publishable (anon) key:

- Database: Supabase project `farm-direct-andhra` (Mumbai / ap-south-1),
  tables `public.farms` and `public.listings`
- Photos: public Supabase Storage bucket `farm-photos`
- Config (project URL, anon key, bucket, app name) lives in ONE place:
  `src/config.ts`. The key in there is the publishable key, which is
  safe to ship in frontend code — never put a `service_role` key here.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages at farm.vertonow.in

1. Create a GitHub repo (e.g. `farm-direct-andhra`) and push this
   folder to its `main` branch.
2. In the repo: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**. The workflow in `.github/workflows/deploy.yml`
   builds the site and publishes it on every push to `main`.
3. `public/CNAME` already contains `farm.vertonow.in`, so Pages will
   claim that custom domain automatically.
4. At GoDaddy (where vertonow.in lives), add one DNS record:
   - Type: `CNAME`
   - Name: `farm`
   - Value: `<your-github-username>.github.io`
   - TTL: default

   The root `vertonow.in` site is untouched — this only adds the
   `farm` subdomain.
5. Once DNS resolves, GitHub issues the HTTPS certificate
   automatically (Settings → Pages → Enforce HTTPS).

## Layout

- `src/App.tsx` — buyer map home, search / goods / crop-catalogue /
  account tabs, farm detail, floating Telugu bottom nav
- `src/MapView.tsx` + `src/map_helpers.mjs` + `public/hatch-maps.*` —
  interactive map with round photo pins, price pills, live pulse
- `src/StoryViewer.tsx` — full-screen farm stories viewer
- `src/FarmerForm.tsx` — one-screen farmer posting form (GPS location,
  product, price, photo)
- `src/supabaseApi.ts` — ALL data access: direct Supabase reads/writes
  and photo uploads from the browser (search aliases, freshness flag,
  Asia/Kolkata "today")
- `src/data.ts` — crop catalogue with Telugu names, districts, helpers
- `src/config.ts` — the single config file (rename / rebrand here)
- `SUPABASE-SETUP.sql` — the one-time table/RLS/GRANT setup for
  reference (already run on the live project)
