// Reference data for FarmNest: the 26 districts of Andhra
// Pradesh with approximate district-headquarters coordinates, and a
// produce picker catalog with Telugu names.
//
// District coordinates are ONLY map starting centres and location-picker
// defaults — a farmer always confirms their own spot (GPS or the shown
// centre) before anything is saved, and the form says so.

export interface District {
  name: string;
  lat: number;
  lng: number;
}

export const DISTRICTS: District[] = [
  { name: "Alluri Sitharama Raju", lat: 18.0833, lng: 82.6667 },
  { name: "Anakapalli", lat: 17.6913, lng: 83.0039 },
  { name: "Anantapur", lat: 14.6819, lng: 77.6006 },
  { name: "Annamayya", lat: 14.0583, lng: 78.7514 },
  { name: "Bapatla", lat: 15.9046, lng: 80.4676 },
  { name: "Chittoor", lat: 13.2172, lng: 79.1003 },
  { name: "East Godavari", lat: 17.0005, lng: 81.804 },
  { name: "Eluru", lat: 16.7107, lng: 81.0952 },
  { name: "Guntur", lat: 16.2991, lng: 80.4575 },
  { name: "Kakinada", lat: 16.9891, lng: 82.2475 },
  { name: "Konaseema", lat: 16.5783, lng: 82.0075 },
  { name: "Krishna", lat: 16.1875, lng: 81.1389 },
  { name: "Kurnool", lat: 15.8281, lng: 78.0373 },
  { name: "NTR", lat: 16.5062, lng: 80.648 },
  { name: "Nandyal", lat: 15.4778, lng: 78.4836 },
  { name: "Palnadu", lat: 16.2357, lng: 80.0527 },
  { name: "Parvathipuram Manyam", lat: 18.7833, lng: 83.425 },
  { name: "Prakasam", lat: 15.5057, lng: 80.0499 },
  { name: "Sri Potti Sriramulu Nellore", lat: 14.4426, lng: 79.9865 },
  { name: "Sri Sathya Sai", lat: 14.1659, lng: 77.8096 },
  { name: "Srikakulam", lat: 18.2949, lng: 83.8938 },
  { name: "Tirupati", lat: 13.6288, lng: 79.4192 },
  { name: "Visakhapatnam", lat: 17.6868, lng: 83.2185 },
  { name: "Vizianagaram", lat: 18.1067, lng: 83.3956 },
  { name: "West Godavari", lat: 16.7107, lng: 81.0952 },
  { name: "YSR Kadapa", lat: 14.4673, lng: 78.8242 },
];

export interface Product {
  en: string;
  te: string;
  unit: "kg" | "dozen" | "litre" | "piece" | "quintal" | "bunch" | "bag";
}

export const PRODUCTS: Product[] = [
  { en: "Tomato", te: "టమాటా", unit: "kg" },
  { en: "Onion", te: "ఉల్లిపాయ", unit: "kg" },
  { en: "Banana", te: "అరటిపండు", unit: "dozen" },
  { en: "Mango", te: "మామిడిపండు", unit: "kg" },
  { en: "Coconut", te: "కొబ్బరికాయ", unit: "piece" },
  { en: "Green Chilli", te: "పచ్చిమిరపకాయ", unit: "kg" },
  { en: "Red Chilli (Dry)", te: "ఎండుమిరపకాయ", unit: "kg" },
  { en: "Lemon", te: "నిమ్మకాయ", unit: "dozen" },
  { en: "Papaya", te: "బొప్పాయి", unit: "kg" },
  { en: "Guava", te: "జామపండు", unit: "kg" },
  { en: "Groundnut", te: "వేరుశెనగ", unit: "kg" },
  { en: "Rice", te: "బియ్యం", unit: "bag" },
  { en: "Paddy", te: "వరి", unit: "quintal" },
  { en: "Turmeric", te: "పసుపు", unit: "kg" },
  { en: "Brinjal", te: "వంకాయ", unit: "kg" },
  { en: "Potato", te: "బంగాళాదుంప", unit: "kg" },
  { en: "Drumstick", te: "ములక్కాడ", unit: "kg" },
  { en: "Okra (Lady's Finger)", te: "బెండకాయ", unit: "kg" },
  { en: "Pumpkin", te: "గుమ్మడికాయ", unit: "kg" },
  { en: "Cucumber", te: "దోసకాయ", unit: "kg" },
  { en: "Watermelon", te: "పుచ్చకాయ", unit: "piece" },
  { en: "Sapota", te: "సపోటా", unit: "kg" },
  { en: "Pomegranate", te: "దానిమ్మ", unit: "kg" },
  { en: "Curry Leaves", te: "కరివేపాకు", unit: "bunch" },
  { en: "Coriander", te: "కొత్తిమీర", unit: "bunch" },
  { en: "Eggs", te: "గుడ్లు", unit: "dozen" },
  { en: "Milk", te: "పాలు", unit: "litre" },
  { en: "Honey", te: "తేనె", unit: "litre" },
  { en: "Country Chicken", te: "నాటుకోడి", unit: "piece" },
  { en: "Sweet Lime", te: "బత్తాయి", unit: "kg" },
];

export const UNITS = [
  "kg",
  "dozen",
  "litre",
  "piece",
  "quintal",
  "bunch",
  "bag",
] as const;

export type Unit = (typeof UNITS)[number];

export const UNIT_LABEL: Record<Unit, string> = {
  kg: "కిలోకు",
  dozen: "డజనుకు",
  litre: "లీటరుకు",
  piece: "ఒక్కోదానికి",
  quintal: "క్వింటాలుకు",
  bunch: "కట్టకు",
  bag: "బస్తాకు",
};

export const UNIT_LABEL_EN: Record<Unit, string> = {
  kg: "per kg",
  dozen: "per dozen",
  litre: "per litre",
  piece: "per piece",
  quintal: "per quintal",
  bunch: "per bunch",
  bag: "per bag",
};

/** Short per-unit suffix for price pills, e.g. "₹80/కిలో". */
export const UNIT_PER: Record<Unit, string> = {
  kg: "కిలో",
  dozen: "డజను",
  litre: "లీటరు",
  piece: "పీసు",
  quintal: "క్వింటాలు",
  bunch: "కట్ట",
  bag: "బస్తా",
};

export const UNIT_PER_EN: Record<Unit, string> = {
  kg: "kg",
  dozen: "dozen",
  litre: "litre",
  piece: "piece",
  quintal: "quintal",
  bunch: "bunch",
  bag: "bag",
};

export type Lang = "te" | "en";

/**
 * Which CITY a place belongs to — "hyderabad" or "vizag" (the
 * Visakhapatnam / Andhra Pradesh side). Hyderabad's four Rythu
 * Bazars (Falaknuma, Mehdipatnam, Erragadda, Saroornagar) were
 * added 2026-12-09 with Agmarknet modal prices and a city switch,
 * then hidden the same day because the extra tab confused people.
 * They came back 2026-12-09 as location-ordered SECTIONS on the
 * same page (no switch, no hiding): the section order follows the
 * viewer's location, nearest city first. A market is Hyderabad by
 * name; any other place counts as Hyderabad only when its real
 * coordinates sit within 60 km of Hyderabad centre (an individual
 * farmer near Hyderabad belongs there too); everything else is the
 * Vizag/AP side. The two sides are listed TOGETHER in the crop
 * comparison (one flat list, 2026-12-09) but NEVER ranked against
 * each other — no "Cheapest" badge, no price gap across the list —
 * because Vizag lists are RETAIL and Hyderabad lists are Agmarknet
 * MODAL (see marketPriceSource); each row instead carries its own
 * city, price type and date.
 */
const HYDERABAD_MARKET_NAMES = /falaknuma|mehdipatnam|erragadda|saroornagar/i;

export const HYDERABAD_CENTRE = { lat: 17.385, lng: 78.4867 };
const HYDERABAD_NEAR_KM = 60;

export function isHyderabadMarketFarm(farm: { farmerName: string }): boolean {
  return HYDERABAD_MARKET_NAMES.test(farm.farmerName);
}

export type CitySide = "hyderabad" | "vizag";

export function farmCity(farm: {
  farmerName: string;
  lat: number | null;
  lng: number | null;
}): CitySide {
  if (isHyderabadMarketFarm(farm)) return "hyderabad";
  if (farm.lat !== null && farm.lng !== null) {
    if (
      haversineKm({ lat: farm.lat, lng: farm.lng }, HYDERABAD_CENTRE) <=
      HYDERABAD_NEAR_KM
    )
      return "hyderabad";
  }
  return "vizag";
}

/**
 * Where a market's prices come from. Hyderabad's four markets list
 * Agmarknet MODAL prices (the single official daily price the
 * market committee fixes — most-traded price, not a shop's retail
 * price). Everywhere else lists RETAIL prices (what a buyer pays at
 * the stall / farm). The two must never be RANKED against each other
 * — no "Cheapest" badge, no price gap — even on the same date, and
 * even though both sides now share one flat comparison list (each
 * row carries its own price type and date instead). Returns null
 * for retail places.
 */
export function marketPriceSource(
  farm: { farmerName: string },
  lang: Lang,
): string | null {
  if (!isHyderabadMarketFarm(farm)) return null;
  return lang === "en"
    ? "Agmarknet modal prices"
    : "ఆగ్మార్క్‌నెట్ మోడల్ ధరలు";
}

/**
 * True for a Rythu Bazaar row — a government farmers' MARKET, not an
 * individual farmer's farm. Detected from the name the place was loaded
 * with ("… Rythu Bazaar" / "… Rythu Bazar" — Hyderabad's four markets
 * were loaded spelled "Bazar" with one 'a', Vizag's "Bazaar" with two;
 * both spellings are the same kind of place, so both match). The UI
 * labels these as markets everywhere — including the sheet header
 * count, so a tomato search reads "6 markets", not "4 farms · 2
 * markets".
 */
export function isMarketFarm(farm: { farmerName: string }): boolean {
  return /rythu\s*baza{1,2}r/i.test(farm.farmerName);
}

/**
 * Price-list dates, PER MARKET. Each Rythu Bazaar's loaded prices come
 * from that market's own published price list, and the lists are NOT
 * all from the same day — so the date is looked up by market, never
 * one global date applied to every market:
 * - MVP Rythu Bazaar (Visakhapatnam): @vizag_vegetables' daily rates
 *   reel list for 5 Dec 2026, loaded into Supabase on 2026-12-05.
 * - Patamata Rythu Bazaar (Vijayawada): retail list dated 24 Nov 2026
 *   (news-reported), loaded 2026-11-30. NOT 28 Nov — do not relabel.
 * - Hyderabad's four Rythu Bazars (Falaknuma, Mehdipatnam, Erragadda,
 *   Saroornagar): Agmarknet modal list dated 9 Dec 2026, loaded
 *   2026-12-09. These are MODAL prices, not retail — never rank
 *   them against a Vizag retail price, even though the date matches
 *   MVP's (see farmCity / marketPriceSource).
 * A market with prices but no entry here returns null, and the UI
 * falls back to the listing's own posted date instead of inventing
 * one. Market prices go stale daily; the date is the price list's
 * date, not the day the row was typed in.
 */
export const MARKET_PRICE_DATES: Array<{
  match: RegExp;
  te: string;
  en: string;
  /** The same date as YYYY-MM-DD (Asia/Kolkata) — for freshness math. */
  iso: string;
}> = [
  { match: /\bmvp\b/i, te: "10 డిసెంబర్ 2026", en: "10 Dec 2026", iso: "2026-12-10" },
  { match: /patamata/i, te: "24 నవంబర్ 2026", en: "24 Nov 2026", iso: "2026-11-24" },
  { match: /falaknuma/i, te: "9 డిసెంబర్ 2026", en: "9 Dec 2026", iso: "2026-12-09" },
  { match: /mehdipatnam/i, te: "9 డిసెంబర్ 2026", en: "9 Dec 2026", iso: "2026-12-09" },
  { match: /erragadda/i, te: "9 డిసెంబర్ 2026", en: "9 Dec 2026", iso: "2026-12-09" },
  { match: /saroornagar/i, te: "9 డిసెంబర్ 2026", en: "9 Dec 2026", iso: "2026-12-09" },
];

/** The price-list date for one market as YYYY-MM-DD, or null. */
export function marketPriceDateIso(farm: { farmerName: string }): string | null {
  for (const d of MARKET_PRICE_DATES) {
    if (d.match.test(farm.farmerName)) return d.iso;
  }
  return null;
}

/** The price-list date for one market, or null when it isn't recorded. */
export function marketPriceDate(
  farm: { farmerName: string },
  lang: Lang,
): string | null {
  for (const d of MARKET_PRICE_DATES) {
    if (d.match.test(farm.farmerName)) return d[lang];
  }
  return null;
}

export function unitLabel(unit: Unit, lang: Lang): string {
  return (lang === "en" ? UNIT_LABEL_EN : UNIT_LABEL)[unit];
}

export function unitPer(unit: Unit, lang: Lang): string {
  return (lang === "en" ? UNIT_PER_EN : UNIT_PER)[unit];
}

/** Short "time ago" for a stored instant, in the chosen language. */
export function timeAgo(iso: string, lang: Lang): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (lang === "en") {
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.floor(hrs / 24);
    return `${days} days ago`;
  }
  if (mins < 1) return "ఇప్పుడే";
  if (mins < 60) return `${mins} నిమిషాల క్రితం`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} గంటల క్రితం`;
  const days = Math.floor(hrs / 24);
  return `${days} రోజుల క్రితం`;
}

/** Centre of Andhra Pradesh for the first map view. */
export const AP_CENTRE = { lat: 16.5, lng: 80.6 };

/** Crop emoji shown as the little badge on a farm's map pin and card. */
const PRODUCT_EMOJI: [string, string][] = [
  ["tomato", "🍅"],
  ["onion", "🧅"],
  ["banana", "🍌"],
  ["mango", "🥭"],
  ["coconut", "🥥"],
  ["chilli", "🌶️"],
  ["chili", "🌶️"],
  ["lemon", "🍋"],
  ["lime", "🍋"],
  ["papaya", "🍈"],
  ["guava", "🍐"],
  ["groundnut", "🥜"],
  ["peanut", "🥜"],
  ["rice", "🌾"],
  ["paddy", "🌾"],
  ["turmeric", "🫚"],
  ["brinjal", "🍆"],
  ["eggplant", "🍆"],
  ["potato", "🥔"],
  ["drumstick", "🫛"],
  ["okra", "🫛"],
  ["pumpkin", "🎃"],
  ["cucumber", "🥒"],
  ["watermelon", "🍉"],
  ["sapota", "🍈"],
  ["pomegranate", "🍎"],
  ["curry", "🌿"],
  ["coriander", "🌿"],
  ["egg", "🥚"],
  ["milk", "🥛"],
  ["honey", "🍯"],
  ["chicken", "🐓"],
];

export function productEmoji(productEn: string): string {
  const name = productEn.toLowerCase();
  for (const [key, emoji] of PRODUCT_EMOJI) {
    if (name.includes(key)) return emoji;
  }
  return "🌾";
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatDistance(km: number, lang: Lang = "te"): string {
  if (lang === "en") {
    if (km < 1) return `${Math.round(km * 1000)} m away`;
    if (km < 10) return `${km.toFixed(1)} km away`;
    return `${Math.round(km)} km away`;
  }
  if (km < 1) return `${Math.round(km * 1000)} మీ. దూరంలో`;
  if (km < 10) return `${km.toFixed(1)} కి.మీ. దూరంలో`;
  return `${Math.round(km)} కి.మీ. దూరంలో`;
}

export function postedLabel(
  iso: string,
  todayKolkata: string,
  lang: Lang = "te",
): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const ymd = `${get("year")}-${get("month")}-${get("day")}`;
  if (lang === "en") {
    if (ymd === todayKolkata) return "Posted today";
    const diffMsEn = Date.now() - d.getTime();
    const daysEn = Math.floor(diffMsEn / 86_400_000);
    if (daysEn <= 1) return "Posted yesterday";
    if (daysEn < 30) return `Posted ${daysEn} days ago`;
    return `Posted on ${day}`;
  }
  if (ymd === todayKolkata) return "ఈరోజు పెట్టారు";
  const diffMs = Date.now() - d.getTime();
  const days = Math.floor(diffMs / 86_400_000);
  if (days <= 1) return "నిన్న పెట్టారు";
  if (days < 30) return `${days} రోజుల క్రితం పెట్టారు`;
  return `${day} న పెట్టారు`;
}
