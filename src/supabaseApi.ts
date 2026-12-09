// Direct client-side Supabase data layer — the static-site replacement
// for the old server actions. The browser talks straight to Supabase
// (PostgREST + Storage) with the publishable (anon) key from config.ts —
// never the service_role key — so this exact file runs unchanged on
// GitHub Pages at farm.vertonow.in and inside the Muse artifact.
// Tables: public.farms / public.listings. Photos: public farm-photos
// bucket. A farmer posting on one phone shows up on every other phone
// because there is no server in between any more.

import { createClient } from "@supabase/supabase-js";
import { APP_CONFIG } from "./config";
import { getCurrentLang } from "./i18n";
import { isHiddenMarketFarm } from "./data";

/** Error copy in the interface language the user picked (EN/TE toggle). */
const L = (te: string, en: string) =>
  getCurrentLang() === "en" ? en : te;

export const supabase = createClient(
  APP_CONFIG.supabaseUrl,
  APP_CONFIG.supabaseAnonKey,
);

/* ---------- Row shapes (Supabase tables) ---------- */

interface SupaFarm {
  id: string;
  name: string;
  phone: string;
  village: string | null;
  district: string | null;
  lat: number | null;
  lng: number | null;
  photo_url: string | null;
  /** Only ever set directly in Supabase (by the pilot team after an
   * in-person / phone check) — the app never writes it, so a farmer
   * cannot mark themselves verified. Column may be absent on older
   * setups, hence optional; anything but true reads as false. */
  verified?: boolean | null;
  /** Farmer's privacy choice: hide the phone number from buyers (no
   * number shown, no Call button — WhatsApp only). Set from the Post
   * your farm form. Column may be absent until the setup SQL is run,
   * hence optional; anything but true reads as false (number shown). */
  hide_phone?: boolean | null;
  created_at: string;
}

interface SupaListing {
  id: string;
  farm_id: string;
  product_en: string;
  product_te: string | null;
  price: number;
  unit: string;
  photo_url: string | null;
  available_today: boolean;
  created_at: string;
  /** Buyer-corrected mark (SUPABASE-SETUP.sql §3d): set BY HAND by the
   * admin in the Table Editor when a crowd-reported price is verified
   * and applied. The app only reads these columns, never writes them;
   * both are optional — the columns may not exist yet. */
  corrected_by_buyers?: boolean | null;
  corrected_at?: string | null;
}

/* ---------- App shapes (unchanged from the server-action era) ---------- */

export type Unit =
  | "kg"
  | "dozen"
  | "litre"
  | "piece"
  | "quintal"
  | "bunch"
  | "bag";

const UNITS: readonly string[] = [
  "kg",
  "dozen",
  "litre",
  "piece",
  "quintal",
  "bunch",
  "bag",
];

export interface Farm {
  id: string;
  farmerName: string;
  phone: string;
  village: string;
  district: string;
  landmark: string | null;
  /**
   * The farmer's OWN coordinates (their GPS fix or a pin they placed
   * themselves). Null when the farm has no real location — NEVER a
   * fallback point: a farm without coordinates gets no map pin, no
   * distance and no coordinate directions, rather than a fake pin at
   * some default place (the old code silently used 16.5, 80.6 — near
   * Vijayawada — for every location-less farm).
   */
  lat: number | null;
  lng: number | null;
  farmPhotoUrl: string | null;
  /** Verified tick — true only when the pilot team set farms.verified
   * in Supabase. Defaults false; no farm is verified yet. */
  verified: boolean;
  /** Privacy: when true, buyers never see this farm's phone number
   * and get no Call button — WhatsApp is the only contact. The number
   * itself is still on the row (WhatsApp links + admin verification
   * need it); it is simply never rendered. Defaults false. */
  hidePhone: boolean;
  createdAt: string;
}

export interface Listing {
  id: string;
  farmId: string;
  productEn: string;
  productTe: string | null;
  priceInr: number;
  unit: Unit;
  quantityText: string | null;
  photoUrl: string | null;
  soldOut: boolean;
  availableToday: boolean;
  availableDate: string | null;
  createdAt: string;
  /** True only when the admin verified a crowd-reported price and
   * applied it by hand (listings.corrected_by_buyers in Supabase).
   * The app shows a small "buyer-corrected" mark with the date. */
  buyerCorrected: boolean;
  buyerCorrectedAt: string | null;
  farm: Farm;
}

export interface ListingsResponse {
  listings: Listing[];
  /**
   * EVERY farm/market place that belongs on the map — including places
   * with no listings yet (e.g. a Rythu Bazaar whose prices aren't
   * posted). A place must never vanish from the map or the place count
   * just because it has nothing listed. Places WITHOUT real coordinates
   * are not included: they get no pin until a real location exists
   * (their listings still appear in the lists). With a search active,
   * a place is included when it has a matching listing or its own
   * name/place matches the search.
   */
  farms: Farm[];
  totalFarms: number;
  today: string;
}

export interface PhotoInput {
  dataBase64: string;
  mimeType: string;
}

export interface ListingInput {
  productEn: string;
  productTe?: string;
  priceInr: number;
  unit: Unit;
  quantityText?: string;
  availableToday: boolean;
  photo?: PhotoInput | null;
}

/* ---------- Helpers (ported from the old server actions) ---------- */

/** Today's calendar date on the farm (Asia/Kolkata), as YYYY-MM-DD. */
export function kolkataToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Strip a phone number down to its last 10 digits (Indian mobile). */
function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** Common transliterations buyers type, mapped to the English product name. */
const SEARCH_ALIASES: Record<string, string[]> = {
  tomato: ["tamata", "tamatar", "tamato"],
  onion: ["ullipaya", "ulli", "ulligadda", "pyaaz", "pyaz"],
  banana: ["aratipandu", "arati", "kela"],
  mango: ["mamidi", "mamidipandu", "aam"],
  chilli: ["mirapakaya", "mirapa", "mirchi", "pachimirapakaya"],
  coconut: ["kobbari", "kobbarikaya", "nariyal"],
  lemon: ["nimmakaya", "nimma", "nimbu"],
  papaya: ["boppayi", "boppayipandu", "papita"],
  guava: ["jama", "jamapandu", "amrud"],
  groundnut: ["verusenaga", "palli", "chenakkaya"],
  rice: ["biyyam", "vari", "chawal"],
  paddy: ["vari", "dhaanyam"],
  turmeric: ["pasupu", "haldi"],
  brinjal: ["vankaya", "baingan"],
  potato: ["bangaladumpa", "alugadda", "alu", "aloo"],
  drumstick: ["mulakkada", "munagakaya"],
  okra: ["bendakaya", "bhindi", "benda"],
  pumpkin: ["gummadikaya", "kaddu"],
  cucumber: ["dosakaya", "kheera"],
  watermelon: ["pucchakaya", "tarbooja"],
  sapota: ["sapota", "chikoo", "chiku"],
  pomegranate: ["danimma", "anar"],
  curry: ["karivepaku"],
  coriander: ["kothimeera", "dhaniya"],
  egg: ["guddu", "gudlu", "anda"],
  milk: ["paalu", "doodh"],
  honey: ["thene", "shahad"],
  chicken: ["kodi", "murgi"],
};

export function searchTerms(query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = new Set<string>([q]);
  for (const [en, aliases] of Object.entries(SEARCH_ALIASES)) {
    if (en.includes(q) || q.includes(en) || aliases.some((a) => a === q)) {
      terms.add(en);
      for (const a of aliases) terms.add(a);
    }
  }
  return [...terms];
}

function farmOut(farm: SupaFarm): Farm {
  return {
    id: farm.id,
    farmerName: farm.name,
    phone: farm.phone,
    village: farm.village ?? "",
    district: farm.district ?? "",
    landmark: null,
    // Pass the stored coordinates through untouched. When a farm has
    // none, lat/lng stay null — no invented fallback point (the old
    // `?? 16.5 / ?? 80.6` put every location-less farm on the map near
    // Vijayawada). Callers use farmCoords() and simply give such a
    // farm no pin, no distance and no coordinate directions.
    lat: farm.lat,
    lng: farm.lng,
    farmPhotoUrl: farm.photo_url,
    verified: farm.verified === true,
    hidePhone: farm.hide_phone === true,
    createdAt: farm.created_at,
  };
}

/** A farm's real coordinates, or null when it has none yet. */
export function farmCoords(
  farm: Farm,
): { lat: number; lng: number } | null {
  return farm.lat !== null && farm.lng !== null
    ? { lat: farm.lat, lng: farm.lng }
    : null;
}

function listingOut(listing: SupaListing, farm: Farm, today: string): Listing {
  // Supabase keeps one freshness flag: available_today. True = available
  // today (green); false = sold out (the farmer's "అయిపోయింది" state).
  const available = listing.available_today === true;
  return {
    id: listing.id,
    farmId: listing.farm_id,
    productEn: listing.product_en,
    productTe: listing.product_te,
    priceInr: Math.round(Number(listing.price)),
    unit: UNITS.includes(listing.unit) ? (listing.unit as Unit) : "kg",
    quantityText: null,
    photoUrl: listing.photo_url,
    soldOut: !available,
    availableToday: available,
    availableDate: available ? today : null,
    createdAt: listing.created_at,
    buyerCorrected: listing.corrected_by_buyers === true,
    buyerCorrectedAt: listing.corrected_at ?? null,
    farm,
  };
}

function supaError(teContext: string, enContext: string): Error {
  return new Error(
    L(
      `${teContext} — కాసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.`,
      `${enContext} — please try again in a little while.`,
    ),
  );
}

async function fetchFarms(): Promise<SupaFarm[]> {
  const { data, error } = await supabase
    .from("farms")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw supaError("పొలాలు లోడ్ కాలేదు", "Farms couldn't load");
  return (data ?? []) as SupaFarm[];
}

async function fetchListings(): Promise<SupaListing[]> {
  const { data, error } = await supabase
    .from("listings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw supaError("పంటలు లోడ్ కాలేదు", "Crops couldn't load");
  return (data ?? []) as SupaListing[];
}

function base64ToBytes(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Uploads already-compressed photo bytes (the form downscales to JPEG
 * before calling this) to the farm-photos bucket and returns the public
 * URL stored on the row — the same flow the server action used to do.
 */
async function uploadPhoto(
  prefix: string,
  photo: PhotoInput | null | undefined,
): Promise<string | null> {
  if (!photo) return null;
  const extByType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const ext = extByType[photo.mimeType];
  if (!ext) throw new Error(L("ఫోటో JPG, PNG లేదా WebP గా ఉండాలి.", "The photo must be JPG, PNG or WebP."));
  const bytes = base64ToBytes(photo.dataBase64);
  if (bytes.length === 0)
    throw new Error(L("ఆ ఫోటో ఖాళీగా వచ్చింది — మళ్ళీ ఎంచుకోండి.", "That photo came through empty — pick it again."));
  if (bytes.length > 8 * 1024 * 1024)
    throw new Error(L("ఆ ఫోటో చాలా పెద్దది — 8 MB కంటే చిన్నది ఎంచుకోండి.", "That photo is too big — pick one under 8 MB."));
  const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await supabase.storage
    .from(APP_CONFIG.photoBucket)
    .upload(path, bytes, { contentType: photo.mimeType, upsert: true });
  if (error)
    throw new Error(L("ఫోటో చేరలేదు — నెట్ చూసి మళ్ళీ ప్రయత్నించండి.", "The photo didn't upload — check your connection and try again."));
  const { data } = supabase.storage
    .from(APP_CONFIG.photoBucket)
    .getPublicUrl(path);
  return data.publicUrl;
}

/* ---------- Reads ---------- */

export async function listListings(args: {
  search?: string;
  district?: string;
  limit?: number;
}): Promise<ListingsResponse> {
  const search = args.search ?? "";
  const district = args.district ?? "";
  // Cap kept at 200: total listings are ~140, and the old 100-row
  // cap would silently drop a whole market's board.
  const limit = args.limit ?? 200;
  const today = kolkataToday();
  const [farmRowsAll, listingRows] = await Promise.all([
    fetchFarms(),
    fetchListings(),
  ]);
  // Hyderabad's four markets stay dormant in Supabase but hidden
  // from the app (removed 2026-12-09 — the extra city tab confused
  // people). Filter here so no Hyderabad row ever reaches the UI.
  const farmRows = farmRowsAll.filter(
    (fr) => !isHiddenMarketFarm({ farmerName: fr.name }),
  );
  const farmById = new Map(farmRows.map((f) => [f.id, f]));
  const terms = searchTerms(search);
  // The exact words the buyer typed — the ONLY text ever matched
  // against a farm's place (see the filter below).
  const placeQ = search.trim().toLowerCase();
  const districtQ = district.trim().toLowerCase();
  const matched = listingRows.filter((l) => {
    const farm = farmById.get(l.farm_id);
    if (!farm) return false;
    if (districtQ && (farm.district ?? "").toLowerCase() !== districtQ)
      return false;
    if (terms.length > 0) {
      const en = l.product_en.toLowerCase();
      const te = (l.product_te ?? "").toLowerCase();
      // Product terms — the typed word PLUS its alias expansion —
      // match the PRODUCT name only, never the place. The old code
      // also ran the aliases against village/district, so searching
      // "groundnut" expanded to its alias "palli" and matched every
      // farm in Anakapalli district (e.g. a country-chicken farm in
      // Tummapala, Anakapalli) as if it sold groundnut.
      const productHit = terms.some(
        (t) => en.includes(t) || te.includes(t),
      );
      // Place search still works, but only with the words the buyer
      // actually typed — never an expanded product alias.
      const place =
        `${farm.name} ${farm.village ?? ""} ${farm.district ?? ""}`.toLowerCase();
      const placeHit = placeQ !== "" && place.includes(placeQ);
      if (!productHit && !placeHit) return false;
    }
    return true;
  });
  const rank = (l: SupaListing) => (l.available_today ? 0 : 1);
  matched.sort((a, b) => rank(a) - rank(b));
  const farmOutCache = new Map<string, Farm>();
  const out: Listing[] = [];
  for (const l of matched.slice(0, limit)) {
    const farmRow = farmById.get(l.farm_id);
    if (!farmRow) continue;
    let fo = farmOutCache.get(farmRow.id);
    if (!fo) {
      fo = farmOut(farmRow);
      farmOutCache.set(farmRow.id, fo);
    }
    out.push(listingOut(l, fo, today));
  }
  // All places for the map pins + place count, not just the ones behind
  // the matched listings — a market with no listings still gets a pin.
  const matchedFarmIds = new Set(matched.map((l) => l.farm_id));
  const farmsOut = farmRows
    .filter((fr) => {
      // No real coordinates → no map pin (never a fallback point).
      if (fr.lat === null || fr.lng === null) return false;
      if (districtQ && (fr.district ?? "").toLowerCase() !== districtQ)
        return false;
      if (terms.length === 0) return true;
      if (matchedFarmIds.has(fr.id)) return true;
      // Same rule as the listing filter: a place earns its pin from
      // the buyer's own typed words, never from an expanded product
      // alias ("palli" must not pin every Anakapalli farm on a
      // groundnut search).
      const place =
        `${fr.name} ${fr.village ?? ""} ${fr.district ?? ""}`.toLowerCase();
      return placeQ !== "" && place.includes(placeQ);
    })
    .map((fr) => {
      let fo = farmOutCache.get(fr.id);
      if (!fo) {
        fo = farmOut(fr);
        farmOutCache.set(fr.id, fo);
      }
      return fo;
    });
  return { listings: out, farms: farmsOut, totalFarms: farmRows.length, today };
}

export async function getFarm(args: { farmId: string }): Promise<{
  farm: Farm | null;
  listings: Listing[];
  today: string;
}> {
  const today = kolkataToday();
  const { data: farmRows, error } = await supabase
    .from("farms")
    .select("*")
    .eq("id", args.farmId)
    .limit(1);
  if (error) throw supaError("పొలం లోడ్ కాలేదు", "The farm couldn't load");
  const farmRow = (farmRows ?? [])[0] as SupaFarm | undefined;
  if (!farmRow) return { farm: null, listings: [], today };
  // A hidden market (Hyderabad, dormant in Supabase) must not open
  // from a stale direct link either — treat it as not found.
  if (isHiddenMarketFarm({ farmerName: farmRow.name }))
    return { farm: null, listings: [], today };
  const fo = farmOut(farmRow);
  const { data: listingRows, error: listError } = await supabase
    .from("listings")
    .select("*")
    .eq("farm_id", args.farmId)
    .order("created_at", { ascending: false });
  if (listError) throw supaError("పంటలు లోడ్ కాలేదు", "Crops couldn't load");
  return {
    farm: fo,
    listings: ((listingRows ?? []) as SupaListing[]).map((l) =>
      listingOut(l, fo, today),
    ),
    today,
  };
}

/* ---------- Visit counter ---------- */

/**
 * Guards the ONE insert per page load: VisitRecorder at the App
 * root and VisitCounter in the Account tab may both call
 * recordVisitAndGetTotal, and React may re-run effects, but a
 * single load of the site must never be counted twice. A full
 * reload starts a new JS context, so this resets and the new
 * load counts once more.
 */
let visitInsertStarted = false;

/**
 * Records this page load as one visit in public.visits (a row with
 * only an id + created_at — no cookies, no names, no locations, no
 * device info) and returns the new total number of visits.
 *
 * Returns null on ANY failure (offline, or the visits table not
 * created yet because the setup SQL hasn't been run): the caller
 * then shows nothing at all — no "0", no placeholder, no error.
 * The count starts from zero the day the table goes live; past
 * visits were never recorded and are never faked.
 */
export async function recordVisitAndGetTotal(): Promise<number | null> {
  try {
    if (!visitInsertStarted) {
      visitInsertStarted = true;
      const { error: insError } = await supabase
        .from("visits")
        .insert({});
      if (insError) return null;
    }
    const { count, error } = await supabase
      .from("visits")
      .select("*", { count: "exact", head: true });
    if (error || count === null) return null;
    return count;
  } catch {
    return null;
  }
}

/* ---------- Writes ---------- */

export async function createFarm(args: {
  farmerName: string;
  phone: string;
  village?: string;
  district?: string;
  lat: number;
  lng: number;
  farmPhoto?: PhotoInput | null;
  /** Hide the number from buyers (WhatsApp-only contact). */
  hidePhone?: boolean;
  listings: ListingInput[];
}): Promise<{ farmId: string; listingIds: string[] }> {
  const phone = normalisePhone(args.phone);
  if (!/^[6-9]\d{9}$/.test(phone))
    throw new Error(
      L("ఇది సరైన 10 అంకెల మొబైల్ నంబర్ లా లేదు — ఒకసారి చూసి మళ్ళీ రాయండి.", "That doesn't look like a valid 10-digit mobile number — check it and write it again."),
    );
  // A farm is never saved without its real location: no default or
  // fallback point is ever written in its place (the form blocks the
  // post first with this same message; this is the last-line guard).
  if (!Number.isFinite(args.lat) || !Number.isFinite(args.lng))
    throw new Error(
      L(
        "మీ పంటను మ్యాప్‌లో చూపించడానికి స్థానం అవసరం — దయచేసి స్థానాన్ని అనుమతించండి లేదా మ్యాప్‌లో మీ ఊరు ఎంచుకోండి.",
        "Location is needed to show your crop on the map — please allow location or pick your village on the map.",
      ),
    );
  const farmPhotoUrl = await uploadPhoto("farms", args.farmPhoto);
  const farmRow = {
    name: args.farmerName,
    phone,
    village: args.village || null,
    district: args.district || null,
    lat: args.lat,
    lng: args.lng,
    photo_url: farmPhotoUrl,
  };
  // hide_phone is a newer column: if the live table doesn't have it
  // yet (setup SQL not re-run), PostgREST refuses the insert — retry
  // without the flag rather than failing the whole post. The number
  // then shows until the column exists, which is the safe default.
  let { data: farmRows, error } = await supabase
    .from("farms")
    .insert({ ...farmRow, hide_phone: args.hidePhone === true })
    .select();
  if (error) {
    ({ data: farmRows, error } = await supabase
      .from("farms")
      .insert(farmRow)
      .select());
  }
  if (error) throw supaError("పొలం సేవ్ కాలేదు", "The farm couldn't be saved");
  const farmId = (farmRows ?? [])[0]?.id as string | undefined;
  if (!farmId) throw new Error(L("పొలం సేవ్ కాలేదు — మళ్ళీ ప్రయత్నించండి.", "The farm couldn't be saved — please try again."));

  const listingIds: string[] = [];
  for (const item of args.listings) {
    const photoUrl = await uploadPhoto("listings", item.photo);
    const { data: rows, error: insError } = await supabase
      .from("listings")
      .insert({
        farm_id: farmId,
        product_en: item.productEn,
        product_te: item.productTe?.trim() ? item.productTe.trim() : null,
        price: item.priceInr,
        unit: item.unit,
        photo_url: photoUrl,
        available_today: item.availableToday,
      })
      .select();
    if (insError) throw supaError("వస్తువు సేవ్ కాలేదు", "The item couldn't be saved");
    const listingId = (rows ?? [])[0]?.id as string | undefined;
    if (listingId) listingIds.push(listingId);
  }
  return { farmId, listingIds };
}

export async function addListing(args: {
  farmId: string;
  listing: ListingInput;
}): Promise<{ listingId: string }> {
  const { data: farmRows, error: farmError } = await supabase
    .from("farms")
    .select("id")
    .eq("id", args.farmId)
    .limit(1);
  if (farmError) throw supaError("పొలం దొరకలేదు", "The farm wasn't found");
  if (!(farmRows ?? [])[0]) throw new Error(L("ఆ పొలం దొరకలేదు.", "That farm wasn't found."));
  const item = args.listing;
  const photoUrl = await uploadPhoto("listings", item.photo);
  const { data: rows, error } = await supabase
    .from("listings")
    .insert({
      farm_id: args.farmId,
      product_en: item.productEn,
      product_te: item.productTe?.trim() ? item.productTe.trim() : null,
      price: item.priceInr,
      unit: item.unit,
      photo_url: photoUrl,
      available_today: item.availableToday,
    })
    .select();
  if (error) throw supaError("వస్తువు సేవ్ కాలేదు", "The item couldn't be saved");
  const listingId = (rows ?? [])[0]?.id as string | undefined;
  if (!listingId)
    throw new Error(L("వస్తువు సేవ్ కాలేదు — మళ్ళీ ప్రయత్నించండి.", "The item couldn't be saved — please try again."));
  return { listingId };
}

/* REMOVED (security fix, 2026-11-29): setAvailability + deleteListing.
 * They let ANY visitor flip another farmer's listing to sold out / back
 * on sale, or delete it outright — no login, no ownership check, so a
 * competitor could kill a farmer's sales in two taps. The client no
 * longer exposes ANY update or delete of existing farms/listings:
 * availability changes only when the owner asks on WhatsApp and the
 * pilot admin edits the row directly in Supabase. SUPABASE-SETUP.sql
 * enforces the same rule at the database (anon role: SELECT + INSERT
 * only, no UPDATE/DELETE policies or grants), so even a hand-crafted
 * PostgREST call from the public key cannot change an existing row. */

/* ---------- Crowd price corrections ---------- */

/**
 * Crowd correction of market prices (2026-12-09, pilot). A buyer who
 * spots a wrong price reports the price they actually saw, optionally
 * with a photo of the market board. ONE report changes NOTHING on the
 * board — a correction only becomes "ready for review" when
 * CORRECTION_THRESHOLD different reporters agree on the SAME price for
 * the SAME listing (a report with a photo counts as 2), and even then
 * the price only changes when the admin verifies it and edits the
 * listing by hand in Supabase. The app never updates a price itself.
 *
 * Table public.price_corrections (SUPABASE-SETUP.sql §3c): anon SELECT
 * + INSERT only, same rule as farms/listings. Until that SQL is run,
 * PostgREST answers PGRST205 ("table not found") — every function
 * here degrades on purpose: submit throws CORRECTIONS_TABLE_MISSING
 * (the sheet then offers the WhatsApp fallback) and the summary
 * reader returns an empty map, so a missing table never breaks the
 * price board itself.
 */

/** How many agreeing reporters make a correction "ready for review". */
export const CORRECTION_THRESHOLD = 3;

const REPORTER_KEY = "farmnest-reporter-id";

/**
 * The reporter's fingerprint: a random per-browser id stored in
 * localStorage — never a name, phone number or anything personal.
 * It exists ONLY so 3 reports from the same phone can't fake a
 * consensus (and so one phone can't report the same price twice and
 * count twice). A fresh browser = a fresh id, which is fine for a
 * pilot — the admin still verifies every correction by hand.
 */
export function getReporterId(): string {
  try {
    let id = window.localStorage.getItem(REPORTER_KEY);
    if (!id) {
      id = `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(REPORTER_KEY, id);
    }
    return id;
  } catch {
    return `r-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface CorrectionSummaryEntry {
  /** Weight >= CORRECTION_THRESHOLD: ready for admin review. */
  ready: boolean;
  /** The price most reporters agree on for this listing. */
  reportedPrice: number;
  /** Distinct reporters behind the leading price. */
  reporterCount: number;
  /** Agreement weight: a report with a photo counts 2, text counts 1. */
  weight: number;
  hasPhoto: boolean;
  photoUrl: string | null;
}

export type CorrectionSummary = Map<string, CorrectionSummaryEntry>;

interface SupaCorrection {
  listing_id: string;
  reported_price: number;
  reporter_id: string;
  photo_url: string | null;
}

/**
 * Downscale a market-board photo to max 800px JPEG before upload —
 * same canvas pattern as the farmer form (which uses 1600px), just
 * smaller: a board photo only needs to be legible, and ~800px WebP/
 * JPEG stays well under 200 KB. Falls back to the raw file if the
 * canvas path fails.
 */
export async function compressBoardPhoto(file: File): Promise<PhotoInput> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const max = 800;
    const scale = Math.min(
      1,
      max / Math.max(img.naturalWidth, img.naturalHeight),
    );
    if (scale < 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const cx = canvas.getContext("2d");
      if (cx) {
        cx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.85),
        );
        URL.revokeObjectURL(url);
        if (blob) return fileToBase64(blob);
      }
    }
    URL.revokeObjectURL(url);
  } catch {
    /* fall through to the raw file */
  }
  return fileToBase64(file);
}

export interface CorrectionSubmitResult {
  ready: boolean;
  entry: CorrectionSummaryEntry | null;
}

/**
 * Files one correction. Throws an Error with message
 * "CORRECTIONS_TABLE_MISSING" when the price_corrections table
 * doesn't exist yet (setup SQL §3c not run) — the caller offers the
 * WhatsApp fallback instead. Any other failure is a plain send error.
 */
export async function submitPriceCorrection(args: {
  listingId: string;
  farmId: string;
  cropEn: string;
  reportedPrice: number;
  photo?: PhotoInput | null;
}): Promise<CorrectionSubmitResult> {
  // Detect the missing table FIRST, before uploading any photo:
  // an orphan board photo in storage would be harmless but pointless.
  const { error: probeError } = await supabase
    .from("price_corrections")
    .select("id", { head: true, count: "exact" })
    .limit(1);
  if (probeError) {
    const msg = `${probeError.code ?? ""} ${probeError.message}`;
    if (/PGRST205|42P01|Could not find the table/i.test(msg))
      throw new Error("CORRECTIONS_TABLE_MISSING");
    throw supaError("ధర సరిచేయడం కాలేదు", "The correction couldn't be sent");
  }
  const photoUrl = await uploadPhoto("corrections", args.photo);
  const { error } = await supabase.from("price_corrections").insert({
    listing_id: args.listingId,
    farm_id: args.farmId,
    crop_en: args.cropEn,
    reported_price: args.reportedPrice,
    photo_url: photoUrl,
    status: "pending",
    reporter_id: getReporterId(),
  });
  if (error)
    throw supaError("ధర సరిచేయడం కాలేదు", "The correction couldn't be sent");
  const summary = await getCorrectionSummary([args.listingId]);
  const entry = summary.get(args.listingId) ?? null;
  return { ready: entry?.ready ?? false, entry };
}

/**
 * Agreement summary for a set of listings: the leading reported price
 * per listing and whether it reached the review threshold. Pending
 * corrections only — approved/rejected rows never count. Returns an
 * empty map on ANY failure (table missing, offline): a missing
 * corrections table must never break the price board.
 */
export async function getCorrectionSummary(
  listingIds: string[],
): Promise<CorrectionSummary> {
  const out: CorrectionSummary = new Map();
  const ids = [...new Set(listingIds)].filter(Boolean);
  if (ids.length === 0) return out;
  try {
    const { data, error } = await supabase
      .from("price_corrections")
      .select("listing_id, reported_price, reporter_id, photo_url")
      .eq("status", "pending")
      .in("listing_id", ids);
    if (error || !data) return out;
    const rows = data as unknown as SupaCorrection[];
    // Group per listing + price; one reporter counts once per price,
    // a photo counts double (photo beats text).
    const groups = new Map<
      string,
      { listingId: string; price: number; reporters: Map<string, boolean> }
    >();
    for (const row of rows) {
      const price = Number(row.reported_price);
      if (!Number.isFinite(price)) continue;
      const key = `${row.listing_id}|${price}`;
      let g = groups.get(key);
      if (!g) {
        g = { listingId: row.listing_id, price, reporters: new Map() };
        groups.set(key, g);
      }
      const had = g.reporters.get(row.reporter_id);
      g.reporters.set(row.reporter_id, had === true || row.photo_url !== null);
    }
    for (const g of groups.values()) {
      let weight = 0;
      let hasPhoto = false;
      for (const withPhoto of g.reporters.values()) {
        weight += withPhoto ? 2 : 1;
        if (withPhoto) hasPhoto = true;
      }
      const prev = out.get(g.listingId);
      if (prev && prev.weight >= weight) continue;
      out.set(g.listingId, {
        ready: weight >= CORRECTION_THRESHOLD,
        reportedPrice: g.price,
        reporterCount: g.reporters.size,
        weight,
        hasPhoto,
        photoUrl: null,
      });
    }
    // Photo link for the leading price, when one exists.
    for (const row of rows) {
      const e = out.get(row.listing_id);
      if (
        e &&
        row.photo_url &&
        Number(row.reported_price) === e.reportedPrice &&
        !e.photoUrl
      )
        e.photoUrl = row.photo_url;
    }
    return out;
  } catch {
    return out;
  }
}

/**
 * WhatsApp message to the admin when a correction group hits the
 * review threshold: crop, market, listed price, reported price, how
 * many buyers agree, photo link when one exists. The admin verifies
 * and applies the change by hand in Supabase — exactly like the
 * sold-out / Edit / Delete WhatsApp flow. Never auto-applies.
 */
export function correctionReviewUrl(args: {
  listing: Listing;
  reportedPrice: number;
  reporterCount: number;
  photoUrl: string | null;
  lang: "te" | "en";
}): string {
  const number = APP_CONFIG.whatsappPostingNumber.replace(/\D/g, "");
  const crop =
    args.lang === "en"
      ? args.listing.productEn
      : (args.listing.productTe ?? args.listing.productEn);
  const listed = `₹${args.listing.priceInr.toLocaleString("en-IN")}/${args.listing.unit}`;
  const reported = `₹${args.reportedPrice.toLocaleString("en-IN")}/${args.listing.unit}`;
  const text =
    args.lang === "en"
      ? `Price correction — ready for review\nCrop: ${crop}\nMarket: ${args.listing.farm.farmerName}\nListed price: ${listed}\nReported price: ${reported}\nReports: ${args.reporterCount} buyers agree\nPhoto: ${args.photoUrl ?? "No photo"}`
      : `ధర సరిచేయాలి — సమీక్షకు సిద్ధంగా ఉంది\nపంట: ${crop}\nమార్కెట్: ${args.listing.farm.farmerName}\nఉన్న ధర: ${listed}\nచెప్పిన ధర: ${reported}\nనివేదికలు: ${args.reporterCount} మంది కొనుగోలుదారులు అంగీకరించారు\nఫోటో: ${args.photoUrl ?? "ఫోటో లేదు"}`;
  return number
    ? `https://wa.me/${number}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * WhatsApp fallback for a SINGLE correction, used only when the
 * price_corrections table doesn't exist yet (setup SQL §3c not run):
 * the buyer still gets their correction to the admin, just over
 * WhatsApp instead of the table. A board photo can't ride in the
 * link — the message says the buyer has one, so the admin asks for
 * it in chat.
 */
export function correctionFallbackUrl(args: {
  listing: Listing;
  reportedPrice: number;
  hasPhoto: boolean;
  lang: "te" | "en";
}): string {
  const number = APP_CONFIG.whatsappPostingNumber.replace(/\D/g, "");
  const crop =
    args.lang === "en"
      ? args.listing.productEn
      : (args.listing.productTe ?? args.listing.productEn);
  const listed = `₹${args.listing.priceInr.toLocaleString("en-IN")}/${args.listing.unit}`;
  const reported = `₹${args.reportedPrice.toLocaleString("en-IN")}/${args.listing.unit}`;
  const text =
    args.lang === "en"
      ? `Price correction\nCrop: ${crop}\nMarket: ${args.listing.farm.farmerName}\nListed price: ${listed}\nI saw today: ${reported}${args.hasPhoto ? "\nI have a photo of the market board — ask me for it." : ""}`
      : `ధర సరిచేయాలి\nపంట: ${crop}\nమార్కెట్: ${args.listing.farm.farmerName}\nఉన్న ధర: ${listed}\nనేను ఈరోజు చూసిన ధర: ${reported}${args.hasPhoto ? "\nమార్కెట్ బోర్డు ఫోటో నా దగ్గర ఉంది — అడగండి." : ""}`;
  return number
    ? `https://wa.me/${number}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Encode a File/Blob as base64 + mime type (replaces the Muse SDK helper). */
export async function fileToBase64(
  file: Blob,
): Promise<{ dataBase64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(L("ఫోటో చదవడం కాలేదు.", "Couldn't read that photo.")));
    reader.readAsDataURL(file);
  });
  const dataBase64 = dataUrl.split(",")[1] ?? "";
  return { dataBase64, mimeType: file.type || "image/jpeg" };
}
