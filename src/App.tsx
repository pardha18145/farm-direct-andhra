import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { FIELDS } from "./fields";
import {
  listListings,
  getFarm,
  farmCoords,
  recordVisitAndGetTotal,
  searchTerms,
  submitPriceCorrection,
  getCorrectionSummary,
  correctionReviewUrl,
  correctionFallbackUrl,
  compressBoardPhoto,
  CORRECTION_THRESHOLD,
  type CorrectionSummary,
  type CorrectionSummaryEntry,
  type PhotoInput,
  type Listing,
  type Farm,
  type ListingsResponse,
} from "./supabaseApi";
import { mapsDirectionsUrl } from "./map_helpers.mjs";
import { FarmMap, type MapFarmPlace } from "./MapView";
import { FarmerForm, AddListingForm } from "./FarmerForm";
import {
  PRODUCTS,
  farmCity,
  formatDistance,
  haversineKm,
  isHyderabadMarketFarm,
  isMarketFarm,
  marketPriceDate,
  marketPriceDateIso,
  marketPriceSource,
  postedLabel,
  productEmoji,
  timeAgo,
  unitLabel,
  unitPer,
  type CitySide,
  type Unit,
} from "./data";
import { useLang, LangToggle, type Lang } from "./i18n";
import { APP_CONFIG, whatsappPostUrl } from "./config";
import { extractOwnerCode, makeOwnerCode, parseOwnerCode } from "./ownerCrypto";
import heroImg from "./assets/hero.webp";

type View =
  | { kind: "home" }
  | { kind: "sell" }
  | { kind: "farm"; farmId: string }
  | { kind: "add"; farmId: string; farmName: string };

type BottomTab = "goods" | "map" | "farmdex" | "account";

// Build-time input limits from the (legacy) action schemas — the macro
// only stamps maxLength/min onto inputs; all data still flows through
// the direct Supabase client in supabaseApi.ts, never through actions.
// The GitHub Pages export replaces these spreads with plain attributes.


/**
 * Top crop pills for the map home: SMALL, slim, tight white pills (4px
 * gap) with a classy minimal line icon in dark green — no cartoon
 * emojis. Order matches the mockup — tomato, onion, mango, banana
 * first. The label (and the search it runs) follows the EN/TE toggle:
 * Telugu name in TE, English in EN. Tapped pill turns deep green.
 */
const POPULAR_PILLS: { te: string; en: string; icon: PillIconName }[] = [
  { te: "టమాటా", en: "Tomato", icon: "tomato" },
  { te: "ఉల్లిపాయ", en: "Onion", icon: "onion" },
  { te: "మామిడి", en: "Mango", icon: "mango" },
  { te: "అరటి", en: "Banana", icon: "banana" },
  { te: "కొబ్బరి", en: "Coconut", icon: "coconut" },
  { te: "మిరపకాయ", en: "Chilli", icon: "chilli" },
  { te: "నిమ్మ", en: "Lemon", icon: "lemon" },
  { te: "బొప్పాయి", en: "Papaya", icon: "papaya" },
  { te: "పసుపు", en: "Turmeric", icon: "turmeric" },
  { te: "వేరుశెనగ", en: "Groundnut", icon: "groundnut" },
];

type PillIconName =
  | "tomato"
  | "onion"
  | "mango"
  | "banana"
  | "coconut"
  | "chilli"
  | "lemon"
  | "papaya"
  | "turmeric"
  | "groundnut";

/** Elegant minimal line icons for the crop pills (stroke = currentColor,
 *  so they sit dark green on white and turn white on the deep-green
 *  active pill). Hand-drawn simple outlines, 24×24. */
function PillIcon({ name }: { name: PillIconName }) {
  const common = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "tomato":
      return (
        <svg {...common}>
          <circle cx="12" cy="13.5" r="7" />
          <path d="M12 6.5c0-1.8.8-3 2.5-3.8" />
          <path d="M7.5 7.6c1.4-1 7.6-1 9 0-.8 1.5-2.6 2.3-4.5 2.3S8.3 9.1 7.5 7.6Z" />
        </svg>
      );
    case "onion":
      return (
        <svg {...common}>
          <path d="M12 4.5c3.4 2.7 5.3 5.4 5.3 8.7a5.3 5.3 0 1 1-10.6 0c0-3.3 1.9-6 5.3-8.7Z" />
          <path d="M9.6 10.8c-.9 1.7-.9 4.3 0 6M14.4 10.8c.9 1.7.9 4.3 0 6" />
          <path d="M12 4.5c0-1 .5-1.9 1.5-2.6" />
        </svg>
      );
    case "mango":
      return (
        <svg {...common}>
          <path d="M9.2 4.6c4-1 9.3 1.9 10.3 6.4.9 4.3-3.4 8.6-7.9 8.3C7.2 19 4.6 15.4 5.1 11.2c.4-3.3 1.8-5.9 4.1-6.6Z" />
          <path d="M12.2 4.6c.3-1.8 1.6-3 3.6-3.4-.2 2-1.4 3.2-3.6 3.4Z" />
        </svg>
      );
    case "banana":
      return (
        <svg {...common}>
          <path d="M5 4.5c.8 7.8 5.6 13 13.8 14-1 1.9-3 2.8-5.1 2.4C8 19.9 4.5 12.4 5 4.5Z" />
          <path d="M8.2 8.3c1 4.6 3.9 8 8.1 9.5" />
        </svg>
      );
    case "coconut":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="9.8" cy="10.3" r="0.4" fill="currentColor" />
          <circle cx="14.2" cy="10.3" r="0.4" fill="currentColor" />
          <circle cx="12" cy="13.6" r="0.4" fill="currentColor" />
        </svg>
      );
    case "chilli":
      return (
        <svg {...common}>
          <path d="M5.6 3.6C5.2 11 9.2 17.6 16.6 20c1.5.5 2.9-.8 2.3-2.2C13.6 15.2 9.9 9.7 9.4 4.3" />
          <path d="M9.4 4.3C9.1 2.9 9.9 1.9 11.4 1.6" />
        </svg>
      );
    case "lemon":
      return (
        <svg {...common}>
          <path d="M4.2 13.8C3.2 9.9 4.3 5.7 8.2 4 12.4 2.2 17 3.4 19 6.6c1.9 3.1 1.2 7.3-1.7 10-2.9 2.7-7.2 3.2-10.3 1.2-1.2-.8-2.3-2.4-2.8-4Z" />
          <path d="M6.5 17.5c2.8-4.4 6.3-7.9 10.8-10.7" />
        </svg>
      );
    case "papaya":
      return (
        <svg {...common}>
          <path d="M12 3c3 0 5 3.9 5 8.5S15 21 12 21s-5-4.1-5-9.5S9 3 12 3Z" />
          <path d="M12 8.6c1.1 0 1.9 1.5 1.9 3.4s-.8 3.4-1.9 3.4-1.9-1.5-1.9-3.4S10.9 8.6 12 8.6Z" />
        </svg>
      );
    case "turmeric":
      return (
        <svg {...common}>
          <path d="M10.2 8.2c2.8-.5 5.4 1.5 5.9 4.3.5 2.9-1.5 5.7-4.3 6.2-2.8.5-5.4-1.5-5.9-4.3-.5-2.9 1.5-5.7 4.3-6.2Z" />
          <path d="M15.8 5.6c1.5-1 3.4-.4 4.2 1.2.7 1.5.1 3.3-1.3 4.1M6.2 13.6C4.7 14.6 4 16.5 4.8 18c.7 1.5 2.5 2.2 4 1.5" />
        </svg>
      );
    case "groundnut":
      return (
        <svg {...common}>
          <path d="M12 3.5c2.2 0 3.5 1.8 3.5 3.9 0 1-.4 1.9-.9 2.6.5.7.9 1.6.9 2.6 0 2.1-1.3 3.9-3.5 3.9s-3.5-1.8-3.5-3.9c0-1 .4-1.9.9-2.6-.5-.7-.9-1.6-.9-2.6 0-2.1 1.3-3.9 3.5-3.9Z" />
          <circle cx="10.6" cy="7.6" r="0.4" fill="currentColor" />
          <circle cx="13.4" cy="11.9" r="0.4" fill="currentColor" />
          <circle cx="10.8" cy="16.2" r="0.4" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * The tight crop-pill row on the map home (under the top search bar):
 * slim white pills, 4px apart, dark-green line icon + label; the tapped
 * pill turns deep green with white icon/text.
 */
function PillsRow({
  searchText,
  onSearchTextChange,
}: {
  searchText: string;
  onSearchTextChange: (value: string) => void;
}) {
  const { lang, L } = useLang();
  return (
    <div
      className="no-scrollbar -mx-3 flex snap-x snap-proximity gap-1 overflow-x-auto px-3 pb-1 pt-2.5 [mask-image:linear-gradient(to_right,black_calc(100%-3.5rem),transparent)]"
      aria-label={L("ఎక్కువగా వెతికేవి", "Popular right now")}
    >
      {POPULAR_PILLS.map((p) => {
        const label = lang === "en" ? p.en : p.te;
        const active = searchText === p.te || searchText === p.en;
        return (
          <button
            key={p.en}
            type="button"
            onClick={() => onSearchTextChange(label)}
            aria-label={L(`${p.te} వెతకండి`, `Search ${p.en}`)}
            aria-pressed={active}
            className={`flex shrink-0 snap-start items-center gap-1 whitespace-nowrap rounded-full py-1.5 pl-2.5 pr-3 text-[13px] font-bold shadow-[0_5px_14px_rgb(0_0_0/0.16)] ring-1 ${
              active
                ? "bg-[#14532d] text-white ring-[#14532d]"
                : "bg-white text-[#14532d] ring-black/5"
            }`}
          >
            <PillIcon name={p.icon} />
            {label}
          </button>
        );
      })}
      {/* Trailing room so the last pill can scroll fully out from
          under the right-edge fade instead of resting half-faded. */}
      <span aria-hidden className="w-8 shrink-0" />
    </div>
  );
}

/** Small green farm-sprout mark — the FarmNest brand mark, shown beside the wordmark above the search bar. */
function SproutMark({ small }: { small?: boolean }) {
  const size = small ? 20 : 30;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="21" stroke="#15803d" strokeWidth="2.4" />
      <path
        d="M24 39v-14"
        stroke="#15803d"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M24 25c0-8-6-12-14-12 0 8 6 13 14 12Z"
        fill="#4ade80"
      />
      <path
        d="M24 21c0-7 5-11 13-11 0 7-5 12-13 11Z"
        fill="#15803d"
      />
    </svg>
  );
}

/** Village/district text when the farmer typed it; GPS-only farms just name the state. */
function locationLine(farm: Farm, lang: Lang = "te"): string {
  const parts = [farm.village, farm.district].filter((s) => s.trim().length > 0);
  if (parts.length > 0) return parts.join(", ");
  return lang === "en" ? "Andhra Pradesh" : "ఆంధ్రప్రదేశ్";
}

/** The product name in the interface language: Telugu name in TE, English in EN. */
function productName(
  listing: { productTe?: string | null; productEn: string },
  lang: Lang,
): string {
  return lang === "en"
    ? listing.productEn
    : (listing.productTe ?? listing.productEn);
}

function directionsUrl(farm: Farm): string | null {
  // Directions ONLY to the farm's own stored coordinates, as
  // https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>
  // — never a name/locality search (which can land on a different
  // place with a similar name), never another place's point. A farm
  // with no real coordinates gets no Directions button at all.
  const coords = farmCoords(farm);
  if (!coords) return null;
  // Label left blank on purpose: placeTarget then takes the
  // coordinates branch, so the destination is exactly "lat,lng".
  return mapsDirectionsUrl({ label: "", ...coords });
}

/** Distance from the viewer to a farm, or null when either has no real location. */
function distanceFrom(
  pos: { lat: number; lng: number } | null,
  farm: Farm,
): number | null {
  if (!pos) return null;
  const coords = farmCoords(farm);
  return coords ? haversineKm(pos, coords) : null;
}

function whatsappUrl(
  phone: string,
  lang: Lang,
  productTe?: string | null,
  productEn?: string,
): string {
  const item = lang === "en" ? (productEn ?? productTe) : (productTe ?? productEn);
  const text =
    lang === "en"
      ? item
        ? `Hello, I saw your ${item} on ${APP_CONFIG.appName}. Is it available today?`
        : `Hello, I saw your farm on ${APP_CONFIG.appName}. What do you have today?`
      : item
        ? `నమస్కారం, మీ ${item} ${APP_CONFIG.appName} లో చూశాను. ఈరోజు ఉందా?`
        : `నమస్కారం, మీ పొలం ${APP_CONFIG.appName} లో చూశాను. ఈరోజు ఏమేమి ఉన్నాయి?`;
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
}

/**
 * A place with a real phone number to call / WhatsApp. A farm with
 * no number on file (phone stored as "") shows prices + directions
 * only, never a dead tel: / wa.me link. (hide_phone farms always
 * have a number, so this guard only ever hides buttons for
 * phone-less market rows.)
 */
function hasPhone(farm: { phone: string }): boolean {
  return farm.phone.trim().length > 0;
}

/**
 * Small verified tick shown next to a farm's name — ONLY when
 * farm.verified is true (set directly in Supabase by the pilot team;
 * the app never sets it and no farm is verified yet). Renders nothing
 * for unverified farms, so existing cards are unchanged.
 */
function VerifiedTick({ farm }: { farm: Farm }) {
  const { L } = useLang();
  if (!farm.verified) return null;
  return (
    <span
      className="ml-1.5 inline-flex shrink-0 align-[-2px]"
      role="img"
      aria-label={L("ధృవీకరించిన రైతు", "Verified farmer")}
      title={L("ధృవీకరించిన రైతు", "Verified farmer")}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#1d9e42" />
        <path
          d="M8 12.5l2.6 2.6L16.5 9"
          fill="none"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** Verified pill for headers/detail — same rule as VerifiedTick. */
function VerifiedPill({ farm }: { farm: Farm }) {
  const { L } = useLang();
  if (!farm.verified) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#d9f6e2] px-2.5 py-1 text-xs font-bold text-[#0d6e2e] ring-1 ring-[#1d9e42]/30">
      ✓ {L("ధృవీకరించబడింది", "Verified")}
    </span>
  );
}

/** Small WhatsApp logo glyph (brand green on light, white on green). */
function WhatsAppGlyph({
  size = 15,
  color = "#25d366",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

/**
 * Step 1 — Share a listing/place on WhatsApp: builds a wa.me share
 * link (no recipient — the farmer picks their own group/contact) with
 * crop, price, farmer name, village and the farm.vertonow.in link.
 */
function listingShareUrl(listing: Listing, lang: Lang): string {
  const farm = listing.farm;
  const crop = productName(listing, lang);
  const place = locationLine(farm, lang);
  const price = `₹${listing.priceInr.toLocaleString("en-IN")}/${unitPer(listing.unit as Unit, lang)}`;
  const text =
    lang === "en"
      ? `${crop} — ${price}\nFarmer: ${farm.farmerName}\nVillage: ${place}\nSee it here: ${APP_CONFIG.siteUrl}`
      : `${crop} — ${price}\nరైతు: ${farm.farmerName}\nఊరు: ${place}\nఇక్కడ చూడండి: ${APP_CONFIG.siteUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function placeShareUrl(farm: Farm, lang: Lang): string {
  const place = locationLine(farm, lang);
  const text =
    lang === "en"
      ? `${farm.farmerName}\nVillage: ${place}\nSee it here: ${APP_CONFIG.siteUrl}`
      : `${farm.farmerName}\nఊరు: ${place}\nఇక్కడ చూడండి: ${APP_CONFIG.siteUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The three per-listing owner requests, all handled the same way. */
type ListingRequestKind = "stock" | "edit" | "delete";

/**
 * Per-listing owner-request links: "Mark as sold out" / "Mark back in
 * stock", "Edit" and "Delete". NONE of them changes the listing —
 * there is deliberately no in-app availability toggle, edit or delete
 * (with no login, a competitor could flip, edit or remove anyone's
 * listing — the bug fixed on 2026-11-29). Each button only opens
 * WhatsApp to the admin receiving number (APP_CONFIG.whatsappPostingNumber)
 * with a pre-filled message naming this exact listing (crop, farm,
 * price) PLUS ONE code only, labelled "ID:": the farm's phone + this
 * listing's ID, lightly scrambled with a secret word so it just looks
 * like a random ID (see ownerCrypto.ts — basic obfuscation, deliberately
 * not real encryption). That scrambled code serves AS the listing's ID
 * in the message — there is no separate plain "Listing ID" line — and
 * the admin unscrambles it in the hidden decoder (#/admin/decode) to
 * recover BOTH the farm phone and the listing ID — the phone is
 * compared with the WhatsApp sender's number before the admin applies
 * the sold-out / edit / delete change in Supabase by hand. All three
 * requests use the exact same single "ID:" code, so the decoder needs
 * no changes for Edit/Delete. For Edit, the farmer types the new
 * price/details in WhatsApp after the pre-filled message (the message
 * ends with a "New price / details:" prompt line for that).
 */
function listingRequestMessage(
  listing: Listing,
  lang: Lang,
  ownerCode: string,
  kind: ListingRequestKind,
): string {
  const farm = listing.farm;
  const crop = productName(listing, lang);
  const price = `₹${listing.priceInr.toLocaleString("en-IN")}/${unitPer(listing.unit as Unit, lang)}`;
  // The label stays "ID:" in both languages so the admin (and the
  // decoder's extractor) always finds the same line. Pardha's call
  // (2026-11-29): the scrambled code IS the listing's ID — it carries
  // the listing ID inside it, so it is labelled simply "ID:".
  const codeLine = ownerCode ? `\nID: ${ownerCode}` : "";
  const details =
    lang === "en"
      ? `Crop: ${crop}\nFarm: ${farm.farmerName}\nPrice: ${price}${codeLine}`
      : `పంట: ${crop}\nపొలం: ${farm.farmerName}\nధర: ${price}${codeLine}`;
  if (kind === "edit")
    return lang === "en"
      ? `Edit — please edit this item\n${details}\nNew price / details:`
      : `సవరించండి — దయచేసి ఈ వస్తువును సవరించండి\n${details}\nకొత్త ధర / వివరాలు:`;
  if (kind === "delete")
    return lang === "en"
      ? `Delete — please remove this item\n${details}`
      : `తొలగించండి — దయచేసి ఈ వస్తువును తొలగించండి\n${details}`;
  return listing.soldOut
    ? lang === "en"
      ? `Back in stock — please mark this item available again\n${details}`
      : `మళ్ళీ స్టాక్ వచ్చింది — దయచేసి ఈ వస్తువును మళ్ళీ అందుబాటులో ఉన్నట్లు గుర్తించండి\n${details}`
    : lang === "en"
      ? `Sold out — please mark this item sold out\n${details}`
      : `అయిపోయింది — దయచేసి ఈ వస్తువును అయిపోయినట్లు గుర్తించండి\n${details}`;
}

/** Synchronous wa.me link for a listing request — no async step, ever. */
function listingRequestUrl(
  listing: Listing,
  lang: Lang,
  ownerCode: string,
  kind: ListingRequestKind,
): string {
  const number = APP_CONFIG.whatsappPostingNumber.replace(/\D/g, "");
  const text = encodeURIComponent(
    listingRequestMessage(listing, lang, ownerCode, kind),
  );
  return number
    ? `https://wa.me/${number}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

/**
 * Action pills on each listing card — deliberately worded as ACTIONS
 * ("Mark as sold out" / "Mark back in stock", "✏️ Edit", "🗑️ Delete"),
 * never as statuses, so they can't be confused with the green/red
 * availability badge near the price (the one status shown on the
 * card). All three are plain WhatsApp links to the admin (see
 * listingRequestUrl) — tapping one changes nothing in the app or in
 * Supabase; the admin verifies the sender against the farm's phone
 * (decoded from the message's single "ID:" code) and applies the
 * change by hand. Same neutral white outlined pill style for all
 * three; the row wraps cleanly when the card is narrow.
 */
function ListingRequestActions({ listing }: { listing: Listing }) {
  const { lang, L } = useLang();
  const soldOut = listing.soldOut;
  // Every href is COMPLETE the moment the card renders. The Owner code
  // is a synchronous XOR scramble (ownerCrypto.ts) — plain JavaScript,
  // no WebCrypto, no async — so it is computed right here during
  // render and baked into each anchor href before anyone taps. Tapping
  // is a plain anchor navigation, so WhatsApp always opens: there is
  // no async step between the tap and the navigation that could
  // swallow it. (The earlier version was a <button> that awaited RSA
  // encryption and then called window.open — by then the tap's
  // user-activation had expired, so the browser silently blocked the
  // popup and NOTHING happened; on the plain-http live site
  // crypto.subtle doesn't even exist.) If the scramble somehow fails,
  // the hrefs fall back to the plain messages with no code line —
  // never a dead tap.
  // There is deliberately NO "Didn't open?" fallback here (removed
  // 2026-12-09): the three wa.me anchors above are the whole
  // feature — no copy-message panel, no tabs, no Copy button.
  let ownerCode = "";
  try {
    ownerCode = makeOwnerCode(listing.farm.phone, listing.id);
  } catch {
    ownerCode = "";
  }

  const pillClass =
    "inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-bold text-[var(--leaf)] shadow-sm ring-1 ring-[var(--leaf)]/40";
  const stockLabel = soldOut
    ? L("మళ్ళీ అందుబాటులో ఉందని చెప్పండి", "Mark back in stock")
    : L("అయిపోయిందని చెప్పండి", "Mark as sold out");
  const editLabel = L("✏️ సవరించండి", "✏️ Edit");
  const deleteLabel = L("🗑️ తొలగించండి", "🗑️ Delete");

  // No phone on file → the admin could never verify the sender
  // against a farm phone, so the request pills are hidden entirely.
  // Price-board rows are maintained by the daily refresh, not by
  // seller requests.
  if (!hasPhone(listing.farm)) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={listingRequestUrl(listing, lang, ownerCode, "stock")}
        target="_blank"
        rel="noopener"
        onClick={(e) => e.stopPropagation()}
        aria-label={
          soldOut
            ? L(
                `${productName(listing, lang)} మళ్ళీ అందుబాటులో ఉందని WhatsApp లో చెప్పండి`,
                `Ask on WhatsApp to mark ${listing.productEn} back in stock`,
              )
            : L(
                `${productName(listing, lang)} అయిపోయిందని WhatsApp లో చెప్పండి`,
                `Ask on WhatsApp to mark ${listing.productEn} as sold out`,
              )
        }
        className={pillClass}
      >
        <WhatsAppGlyph size={14} color="#25d366" />
        {stockLabel}
      </a>
      <a
        href={listingRequestUrl(listing, lang, ownerCode, "edit")}
        target="_blank"
        rel="noopener"
        onClick={(e) => e.stopPropagation()}
        aria-label={L(
          `${productName(listing, lang)} ను సవరించమని WhatsApp లో అడగండి`,
          `Ask on WhatsApp to edit ${listing.productEn}`,
        )}
        className={pillClass}
      >
        {editLabel}
      </a>
      <a
        href={listingRequestUrl(listing, lang, ownerCode, "delete")}
        target="_blank"
        rel="noopener"
        onClick={(e) => e.stopPropagation()}
        aria-label={L(
          `${productName(listing, lang)} ను తొలగించమని WhatsApp లో అడగండి`,
          `Ask on WhatsApp to delete ${listing.productEn}`,
        )}
        className={pillClass}
      >
        {deleteLabel}
      </a>
    </div>
  );
}

/** Round share button used on cards — shares via WhatsApp. */
function ShareButton({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      aria-label={label}
      title={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-lg shadow-md ring-1 ring-black/10"
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#14532d"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="6" r="2.5" />
        <circle cx="18" cy="18" r="2.5" />
        <path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
      </svg>
    </a>
  );
}

function AvailabilityBadge({ listing, today }: { listing: Listing; today: string }) {
  const { L } = useLang();
  if (listing.soldOut)
    return (
      <span className="shrink-0 rounded-full bg-[#8c2b12] px-2.5 py-1 text-xs font-bold text-white">
        {L("అయిపోయింది", "Sold out")}
      </span>
    );
  if (listing.availableToday)
    return (
      <span className="shrink-0 rounded-full bg-[#d9f6e2] px-2.5 py-1 text-xs font-bold text-[#0d6e2e]">
        {L("● ఈరోజు అందుబాటులో ఉంది", "● Available today")}
      </span>
    );
  void today;
  return (
    <span className="shrink-0 rounded-full bg-[var(--turmeric)] px-2.5 py-1 text-xs font-bold text-[#3a2a05]">
      {L("కాల్ చేసి అడగండి", "Call to ask")}
    </span>
  );
}

/**
 * Freshness badge for a price row: WHEN this price was checked.
 * A market's freshness comes from its recorded price-list date
 * (marketPriceDateIso — MVP's list is dated, never "today" for a
 * stale list); an individual farmer's listing uses its own posted
 * day. Plus the buyer-corrected mark: when the admin verified a
 * crowd-reported price and applied it by hand, the row carries a
 * small "buyer-corrected" pill with the date (listings.
 * corrected_by_buyers / corrected_at in Supabase — read-only here).
 */
function CheckedBadge({ listing, today }: { listing: Listing; today: string }) {
  const { L } = useLang();
  const iso = isMarketFarm(listing.farm)
    ? marketPriceDateIso(listing.farm)
    : null;
  // Day difference in Asia/Kolkata calendar days, from YYYY-MM-DD.
  const dayDiff = (a: string, b: string) => {
    const pa = new Date(`${a}T00:00:00+05:30`).getTime();
    const pb = new Date(`${b}T00:00:00+05:30`).getTime();
    if (!Number.isFinite(pa) || !Number.isFinite(pb)) return null;
    return Math.round((pb - pa) / 86_400_000);
  };
  let checked: string | null = null;
  if (iso && today) {
    const d = dayDiff(iso, today);
    if (d === 0) checked = L("✓ ఈరోజు చూశారు", "✓ checked today");
    else if (d === 1) checked = L("✓ నిన్న చూశారు", "✓ checked yesterday");
    else if (d !== null && d > 1)
      checked = L(
        `✓ ${marketPriceDate(listing.farm, "te")} చూశారు`,
        `✓ checked ${marketPriceDate(listing.farm, "en")}`,
      );
  } else if (listing.createdAt && today) {
    const postedDay = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(listing.createdAt));
    const d = dayDiff(postedDay, today);
    if (d === 0) checked = L("✓ ఈరోజు చూశారు", "✓ checked today");
    else if (d === 1) checked = L("✓ నిన్న చూశారు", "✓ checked yesterday");
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {checked && (
        <span className="shrink-0 rounded-full bg-[#e8f5e9] px-2 py-0.5 text-[11px] font-extrabold text-[#14532d] ring-1 ring-[#14532d]/25">
          {checked}
        </span>
      )}
      {listing.buyerCorrected && (
        <span
          className="shrink-0 rounded-full bg-[#fff7e0] px-2 py-0.5 text-[11px] font-extrabold text-[#6b4e00] ring-1 ring-[#b7791f]/40"
          title={L(
            "కొనుగోలుదారులు చెప్పిన ధరను నిర్వాహకుడు సరిచూసి మార్చారు",
            "Buyers reported this price and the admin verified and applied it",
          )}
        >
          {L("👥 కొనుగోలుదారులు సరిచేశారు", "👥 buyer-corrected")}
          {listing.buyerCorrectedAt
            ? ` · ${dayLabel(listing.buyerCorrectedAt)}`
            : ""}
        </span>
      )}
    </span>
  );
}

/**
 * "Ready for review" flag on a price row: 3 different buyers already
 * agree on the same corrected price for this listing, so the admin
 * still has to verify it — the note is visible to everyone (including
 * the admin browsing the app), and the correction sheet offers the
 * WhatsApp review message when the threshold is hit. Never changes
 * the price by itself.
 */
function CorrectionReadyNote({ entry }: { entry: CorrectionSummaryEntry | undefined }) {
  const { L } = useLang();
  if (!entry?.ready) return null;
  return (
    <span className="shrink-0 rounded-full bg-[#fff7e0] px-2 py-0.5 text-[11px] font-extrabold text-[#6b4e00] ring-1 ring-[#b7791f]/40">
      {L(
        `⚑ ${entry.reporterCount} నివేదికలు — సమీక్షకు సిద్ధంగా ఉంది`,
        `⚑ ${entry.reporterCount} reports — ready for review`,
      )}
    </span>
  );
}

/**
 * "Wrong price?" — the crowd-correction entry point on EVERY price
 * row (listing cards, bazaar rows, comparison rows, farm page).
 * The button owns its own CorrectionSheet (open state lives here),
 * so no parent has to thread sheet state through cards — any row can
 * drop this in with just the listing. Tapping opens the sheet; it
 * never changes a price on its own.
 */
function WrongPriceButton({
  listing,
  correction,
  onSubmitted,
}: {
  listing: Listing;
  correction?: CorrectionSummaryEntry;
  onSubmitted?: () => void;
}) {
  const { L } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={L(
          `${productName(listing, "te")} ధర తప్పు అయితే సరిచేయండి`,
          `Report a wrong price for ${listing.productEn}`,
        )}
        className="shrink-0 text-xs font-bold text-[var(--accent)] underline underline-offset-2"
      >
        {L("ధర తప్పా?", "Wrong price?")}
      </button>
      {open && (
        <CorrectionSheet
          listing={listing}
          entry={correction}
          onClose={() => setOpen(false)}
          onSubmitted={onSubmitted}
        />
      )}
    </>
  );
}

/**
 * The correction sheet from the approved mockup (2026-12-09): crop +
 * market, the listed price, a big price input in the listing's own
 * unit, an optional market-board photo, the "3 people must report
 * the same price before we review it" note, and the green "Send
 * correction" button. Footer: "Corrections are checked before the
 * board changes."
 *
 * One report changes NOTHING: the correction is stored in public.
 * price_corrections with status 'pending', and only a group that
 * reaches the threshold is flagged ready for review (see
 * getCorrectionSummary). When the submit makes the group reach the
 * threshold, the sent state shows the green "ready for review" panel
 * with the WhatsApp message to the admin — the admin verifies and
 * applies the change by hand in Supabase. No price is ever
 * auto-changed here.
 */
function CorrectionSheet({
  listing,
  entry,
  onClose,
  onSubmitted,
}: {
  listing: Listing;
  entry?: CorrectionSummaryEntry;
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const { lang, L } = useLang();
  const [priceText, setPriceText] = useState("");
  const [photo, setPhoto] = useState<PhotoInput | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [phase, setPhase] = useState<
    "form" | "sending" | "sent" | "table-missing"
  >("form");
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    ready: boolean;
    entry: CorrectionSummaryEntry | null;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const reportedPrice = Number(priceText);
  const priceValid =
    Number.isFinite(reportedPrice) && reportedPrice > 0 && reportedPrice <= 100000;

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressBoardPhoto(file);
      setPhoto(compressed);
      setPhotoPreview(URL.createObjectURL(file));
    } catch {
      setSendError(
        L("ఫోటో చదవడం కాలేదు — ఫోటో లేకుండా పంపవచ్చు.", "Couldn't read that photo — you can still send without one."),
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const send = async () => {
    if (!priceValid || phase === "sending") return;
    setPhase("sending");
    setSendError(null);
    try {
      const res = await submitPriceCorrection({
        listingId: listing.id,
        farmId: listing.farm.id,
        cropEn: listing.productEn,
        reportedPrice,
        photo,
      });
      setResult(res);
      setPhase("sent");
      onSubmitted?.();
    } catch (e) {
      if (e instanceof Error && e.message === "CORRECTIONS_TABLE_MISSING") {
        // The table isn't live yet (setup SQL §3c not run): don't
        // fail the buyer — offer the WhatsApp fallback instead.
        setPhase("table-missing");
      } else {
        setSendError(
          L(
            "పంపడం కాలేదు — నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
            "Couldn't send — check your connection and try again.",
          ),
        );
        setPhase("form");
      }
    }
  };

  const readyEntry = result?.entry ?? entry ?? null;
  const readyCount = result?.entry?.reporterCount ?? entry?.reporterCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={L("ధర సరిచేయండి", "Correct this price")}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={L("మూసివేయండి", "Close")}
        onClick={onClose}
        className="absolute inset-0 bg-[#14532d]/30 backdrop-blur-[2px]"
      />
      <div className="relative max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] bg-[var(--surface)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-black/10">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold text-[var(--text)]">
            {L("ధర సరిచేయండి", "Correct this price")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={L("మూసివేయండి", "Close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg font-bold text-[var(--text)] ring-1 ring-black/5"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm font-bold text-[var(--text)]">
          <span aria-hidden>{productEmoji(listing.productEn)}</span>{" "}
          {productName(listing, lang)} • {listing.farm.farmerName}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
          {L("ఇప్పుడు ఉన్న ధర:", "Listed price now:")}{" "}
          <span className="font-extrabold text-[#14532d]">
            ₹{listing.priceInr.toLocaleString("en-IN")}/{unitPer(listing.unit as Unit, lang)}
          </span>
        </p>

        {phase === "form" || phase === "sending" ? (
          <>
            {entry && !entry.ready && (
              <p className="mt-3 rounded-xl bg-[var(--surface-alt)] px-3 py-2 text-xs font-bold text-[var(--text)] ring-1 ring-black/5">
                {L(
                  `ఇప్పటికే ${entry.reporterCount} మంది ₹${entry.reportedPrice.toLocaleString("en-IN")} అని చెప్పారు — మీరు కూడా అదే ధర చెబితే సమీక్షకు వెళ్తుంది.`,
                  `${entry.reporterCount} ${entry.reporterCount === 1 ? "buyer has" : "buyers have"} already reported ₹${entry.reportedPrice.toLocaleString("en-IN")} — report the same price and it goes for review.`,
                )}
              </p>
            )}
            <label
              htmlFor="correction-price"
              className="mt-4 block text-sm font-bold text-[var(--text)]"
            >
              {L(
                `మీరు ఈరోజు చూసిన ధర (${unitLabel(listing.unit as Unit, lang)})`,
                `Price you saw today (${unitLabel(listing.unit as Unit, lang)})`,
              )}
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 ring-1 ring-[var(--border)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
              <span aria-hidden className="font-display text-2xl font-extrabold text-[var(--text)]">
                ₹
              </span>
              <input
                id="correction-price"
                type="number"
                inputMode="decimal"
                min={1}
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
                placeholder={String(listing.priceInr)}
                aria-label={L("మీరు చూసిన ధర", "Price you saw")}
                className="font-display min-w-0 flex-1 bg-transparent text-2xl font-extrabold text-[var(--text)] outline-none"
              />
              <span className="text-sm font-bold text-[var(--dim)]">
                /{unitPer(listing.unit as Unit, lang)}
              </span>
            </div>

            <div className="mt-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label={L("మార్కెట్ బోర్డు ఫోటో", "Market board photo")}
                onChange={(e) => {
                  void pickPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {photoPreview ? (
                <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-alt)] p-2 ring-1 ring-black/5">
                  <img
                    src={photoPreview}
                    alt={L("మార్కెట్ బోర్డు ఫోటో", "Market board photo")}
                    className="h-16 w-16 shrink-0 rounded-xl object-cover"
                  />
                  <p className="min-w-0 flex-1 text-xs font-bold text-[var(--text)]">
                    {L(
                      "ఫోటో చేరింది — ఫోటో ఉన్న నివేదికకు రెట్టింపు విలువ ఉంటుంది.",
                      "Photo attached — a report with a photo counts double.",
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null);
                      setPhotoPreview(null);
                    }}
                    aria-label={L("ఫోటో తీసేయండి", "Remove photo")}
                    className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-[var(--text)] ring-1 ring-black/10"
                  >
                    {L("తీసేయండి", "Remove")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={photoBusy}
                  className="w-full rounded-2xl border-2 border-dashed border-[var(--border)] px-4 py-3 text-left text-sm font-bold text-[var(--text)]"
                >
                  {photoBusy
                    ? L("ఫోటో సిద్ధమవుతోంది…", "Preparing the photo…")
                    : L(
                        "📷 మార్కెట్ బోర్డు ఫోటో చేర్చండి (ఐచ్ఛికం)",
                        "📷 Add a photo of the market board (optional)",
                      )}
                </button>
              )}
            </div>

            <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-[var(--surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--dim)] ring-1 ring-black/5">
              <span aria-hidden>ⓘ</span>
              {L(
                `ఒకే ధరను ${CORRECTION_THRESHOLD} మంది చెబితేనే సమీక్షకు వెళ్తుంది — ఒక నివేదికతో ధర మారదు.`,
                `It only goes for review when ${CORRECTION_THRESHOLD} people report the same price — one report never changes a price.`,
              )}
            </p>
            {sendError && (
              <p className="mt-2 text-sm font-bold text-[var(--terra)]">{sendError}</p>
            )}
            <button
              type="button"
              onClick={() => void send()}
              disabled={!priceValid || phase === "sending"}
              className="mt-4 w-full rounded-full bg-[var(--accent)] px-6 py-3.5 text-base font-extrabold text-white shadow-md disabled:opacity-50"
            >
              {phase === "sending"
                ? L("పంపుతోంది…", "Sending…")
                : L("సరిచేయండి — పంపండి", "Send correction")}
            </button>
            <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
              {L(
                "బోర్డు మారకముందే సరిచేతలను సరిచూస్తారు.",
                "Corrections are checked before the board changes.",
              )}
            </p>
          </>
        ) : phase === "sent" ? (
          <>
            <div className="mt-4 rounded-2xl bg-[#e8f5e9] p-4 ring-1 ring-[#14532d]/25">
              <p className="font-display text-lg font-extrabold text-[#14532d]">
                {L("ధన్యవాదాలు ✓", "Thanks ✓")}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--text)]">
                {L(
                  "మీ సరిచేత చేరింది — దాన్ని సరిచూసి, సరైనదైతే బోర్డు మారుస్తాం.",
                  "Your correction is in — we'll check it and update the board if it's right.",
                )}
              </p>
            </div>
            {result?.ready && readyEntry && (
              <div className="mt-3 rounded-2xl bg-[#fff7e0] p-4 ring-1 ring-[#b7791f]/40">
                <p className="font-display text-base font-extrabold text-[#6b4e00]">
                  {L("సమీక్షకు సిద్ధంగా ఉంది ✓", "Ready for review ✓")}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--text)]">
                  {L(
                    `${readyCount} మంది కొనుగోలుదారులు ₹${readyEntry.reportedPrice.toLocaleString("en-IN")} అని అంగీకరించారు. నిర్వాహకుడికి WhatsApp లో పంపితే ఆయన సరిచూసి ధర మారుస్తారు.`,
                    `${readyCount} buyers agree on ₹${readyEntry.reportedPrice.toLocaleString("en-IN")}. Send it to the admin on WhatsApp and he'll verify and update the price.`,
                  )}
                </p>
                <a
                  href={correctionReviewUrl({
                    listing,
                    reportedPrice: readyEntry.reportedPrice,
                    reporterCount: readyCount,
                    photoUrl: readyEntry.photoUrl,
                    lang,
                  })}
                  target="_blank"
                  rel="noopener"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-extrabold text-white shadow-md"
                >
                  <WhatsAppGlyph size={16} color="#ffffff" />
                  {L("నిర్వాహకుడికి WhatsApp చేయండి", "Send to admin on WhatsApp")}
                </a>
              </div>
            )}
            {!result?.ready && (
              <p className="mt-3 text-center text-xs font-semibold text-[var(--dim)]">
                {lang === "en"
                  ? `${Math.max(0, CORRECTION_THRESHOLD - (readyEntry?.weight ?? 1))} more needed for review — it goes when more buyers report the same price.`
                  : `సమీక్షకు ఇంకా ${Math.max(0, CORRECTION_THRESHOLD - (readyEntry?.weight ?? 1))} మంది కావాలి — అదే ధరను మరికొందరు చెబితే వెళ్తుంది.`}
              </p>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-full bg-[var(--surface-alt)] px-6 py-3 text-base font-extrabold text-[var(--text)] ring-1 ring-black/5"
            >
              {L("సరే", "Done")}
            </button>
          </>
        ) : (
          <>
            <div className="mt-4 rounded-2xl bg-[#fff7e0] p-4 ring-1 ring-[#b7791f]/40">
              <p className="font-display text-base font-extrabold text-[#6b4e00]">
                {L("సేవ్ కాలేదు — WhatsApp లో పంపండి", "Couldn't save — send it on WhatsApp")}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--text)]">
                {L(
                  "సరిచేతల పట్టిక ఇంకా సిద్ధం కాలేదు, అందుకే ఇక్కడ సేవ్ కాలేదు. మీ సరిచేత WhatsApp లో నిర్వాహకుడికి పంపండి — ఆయన సరిచూసి ధర మారుస్తారు.",
                  "The corrections table isn't live yet, so it couldn't be saved here. Send your correction to the admin on WhatsApp instead — he'll verify and update the price.",
                )}
              </p>
              <a
                href={correctionFallbackUrl({
                  listing,
                  reportedPrice,
                  hasPhoto: photo !== null,
                  lang,
                })}
                target="_blank"
                rel="noopener"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-extrabold text-white shadow-md"
              >
                <WhatsAppGlyph size={16} color="#ffffff" />
                {L("WhatsApp లో సరిచేత పంపండి", "Send correction on WhatsApp")}
              </a>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-full bg-[var(--surface-alt)] px-6 py-3 text-base font-extrabold text-[var(--text)] ring-1 ring-black/5"
            >
              {L("సరే", "Done")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Green status pill for a market that HAS prices — the "data is here"
 * signal a buyer can read at a glance, with the real item count.
 */
function PricesAvailableBadge({ count }: { count: number }) {
  const { L } = useLang();
  return (
    <span className="shrink-0 rounded-full bg-[#d9f6e2] px-2.5 py-1 text-xs font-bold text-[#0d6e2e] ring-1 ring-[#0d6e2e]/25">
      {count === 1
        ? L("✓ ధరలు ఉన్నాయి • 1 వస్తువు", "✓ Prices available • 1 item")
        : L(
            `✓ ధరలు ఉన్నాయి • ${count} వస్తువులు`,
            `✓ Prices available • ${count} items`,
          )}
    </span>
  );
}

/**
 * Neutral status pill for a market with NO prices yet — deliberately
 * quiet cream/grey, never green, so "no data here" reads differently
 * from "prices available" everywhere it appears.
 */
function NoPricesBadge() {
  const { L } = useLang();
  return (
    <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold text-[var(--dim)] ring-1 ring-black/10">
      {L("ధరలు ఇంకా లేవు", "No prices yet")}
    </span>
  );
}

/**
 * Small note shown wherever a farm HID its number (farms.hide_phone):
 * the buyer sees no number and no Call button, so this line explains
 * why — WhatsApp is the only contact. The number itself is never
 * rendered anywhere when the farm is hidden.
 */
function NumberHiddenNote({ className }: { className?: string }) {
  const { L } = useLang();
  return (
    <p className={`text-xs font-bold text-[var(--dim)] ${className ?? ""}`}>
      🔒 {L("నంబర్ అమ్మకందారు దాచారు", "Number hidden by seller")}
    </p>
  );
}

/**
 * The flex-1 WhatsApp pill that takes the Call button's place on a
 * card whose farm hid its number — WhatsApp becomes the card's main
 * contact action (the wa.me link still carries the number behind the
 * scenes; it is never shown as text).
 */
function WhatsAppMainButton({
  farm,
  productTe,
  productEn,
  small,
}: {
  farm: Farm;
  productTe?: string | null;
  productEn?: string;
  small?: boolean;
}) {
  const { lang, L } = useLang();
  return (
    <a
      href={whatsappUrl(farm.phone, lang, productTe, productEn)}
      target="_blank"
      rel="noopener"
      aria-label={L(
        `${farm.farmerName} కు WhatsApp చేయండి`,
        `WhatsApp ${farm.farmerName}`,
      )}
      className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#25d366] text-center font-extrabold text-white shadow-md ${
        small ? "px-3 py-2.5 text-sm" : "px-3 py-3 text-base"
      }`}
    >
      <WhatsAppGlyph size={small ? 17 : 20} color="#ffffff" />
      WhatsApp
    </a>
  );
}

/**
 * One produce card. In map mode it lives in the snap-scrolling carousel
 * along the bottom of the screen; in the no-map fallback it stacks in a
 * plain list at full width.
 */
function ListingCard({
  listing,
  today,
  selected,
  distanceKm,
  onSelectFarm,
  onOpenFarm,
  className,
  marketItemCount,
  correction,
  onCorrectionSubmitted,
}: {
  listing: Listing;
  today: string;
  selected: boolean;
  distanceKm: number | null;
  onSelectFarm: (farmId: string) => void;
  onOpenFarm: (farmId: string) => void;
  className?: string;
  /** For a market's cards: how many priced items that market has, so
   *  the card can carry the green "Prices available • N items" badge. */
  marketItemCount?: number;
  /** Crowd-correction agreement for this listing, when one exists. */
  correction?: CorrectionSummaryEntry;
  /** Bumps the parent's correction summary after a report is sent. */
  onCorrectionSubmitted?: () => void;
}) {
  const { lang, L } = useLang();
  const farm = listing.farm;
  const dir = directionsUrl(farm);
  // Per-market price-list date (MVP 28 Nov 2026, Patamata 24 Nov 2026 —
  // never one global date on every market). A market whose list date
  // isn't recorded falls back to the listing's own posted date.
  const priceDate = isMarketFarm(farm) ? marketPriceDate(farm, lang) : null;
  return (
    <article
      data-farm-card={farm.id}
      onClick={() => onSelectFarm(farm.id)}
      className={`cursor-pointer rounded-[1.75rem] bg-[var(--surface)] p-3 shadow-[0_12px_32px_rgb(0_0_0/0.20)] ring-1 ring-black/5 transition-transform duration-200 ${
        selected ? "map-selected scale-[1.02]" : ""
      } ${className ?? ""}`}
    >
      <div className="flex gap-3">
        {listing.photoUrl ? (
          <img
            src={listing.photoUrl}
            alt={L(
              `${farm.farmerName} పొలంలో ${listing.productTe ?? listing.productEn}`,
              `${listing.productEn} at ${farm.farmerName}'s farm`,
            )}
            className={`h-[104px] w-[104px] shrink-0 rounded-[1.25rem] object-cover ${
              listing.soldOut ? "opacity-60 grayscale" : ""
            }`}
            loading="lazy"
          />
        ) : (
          <div className="flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-[1.25rem] bg-[var(--surface-alt)]">
            <span aria-hidden className="text-5xl">
              {productEmoji(listing.productEn)}
            </span>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-display text-[34px] font-extrabold leading-none text-[var(--leaf)]">
            ₹{listing.priceInr.toLocaleString("en-IN")}
            <span className="ml-1.5 align-middle text-xs font-semibold text-[var(--dim)]">
              {unitLabel(listing.unit as Unit, lang)}
            </span>
          </p>
          <h3 className="font-display mt-1.5 truncate text-lg font-bold leading-tight text-[var(--text)]">
            {farm.farmerName}
            <VerifiedTick farm={farm} />
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <AvailabilityBadge listing={listing} today={today} />
            <VerifiedPill farm={farm} />
            {isMarketFarm(farm) && (
              <span className="shrink-0 rounded-full bg-[#e8f5e9] px-2.5 py-1 text-xs font-bold text-[#14532d] ring-1 ring-[#14532d]/25">
                {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
              </span>
            )}
            {isMarketFarm(farm) && marketItemCount !== undefined && (
              <PricesAvailableBadge count={marketItemCount} />
            )}
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-[var(--dim)]">
            <span aria-hidden>{productEmoji(listing.productEn)}</span>{" "}
            {productName(listing, lang)}
            {" • "}
            {distanceKm !== null
              ? formatDistance(distanceKm, lang)
              : locationLine(farm, lang)}
          </p>
          {isMarketFarm(farm) && (
            <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
              {priceDate
                ? lang === "en"
                  ? `Prices dated ${priceDate}`
                  : `ధరల తేదీ: ${priceDate}`
                : postedLabel(listing.createdAt, today, lang)}
            </p>
          )}
          {/* Price freshness + crowd correction: when this price was
              checked, the buyer-corrected mark when the admin applied
              a verified report, a "ready for review" flag when 3
              buyers agree — and the "Wrong price?" link that opens
              the correction sheet. None of this ever changes the
              price on its own. */}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <CheckedBadge listing={listing} today={today} />
            <CorrectionReadyNote entry={correction} />
            <WrongPriceButton
              listing={listing}
              correction={correction}
              onSubmitted={onCorrectionSubmitted}
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {farm.hidePhone ? (
          <WhatsAppMainButton
            farm={farm}
            productTe={listing.productTe}
            productEn={listing.productEn}
          />
        ) : hasPhone(farm) ? (
          <>
            <a
              href={`tel:+91${farm.phone}`}
              aria-label={L(
                `${farm.farmerName} కు కాల్ చేయండి`,
                `Call ${farm.farmerName}`,
              )}
              className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-3 text-center text-base font-extrabold text-white shadow-md"
            >
              {L("📞 కాల్ చేయి", "📞 Call")}
            </a>
            <a
              href={whatsappUrl(farm.phone, lang, listing.productTe, listing.productEn)}
              target="_blank"
              rel="noopener"
              aria-label={L(
                `${farm.farmerName} కు WhatsApp చేయండి`,
                `WhatsApp ${farm.farmerName}`,
              )}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] shadow-md"
            >
              <WhatsAppGlyph size={20} color="#ffffff" />
            </a>
          </>
        ) : null}
        <ShareButton
          href={listingShareUrl(listing, lang)}
          label={L(
            `${productName(listing, lang)} ను WhatsApp లో పంచుకోండి`,
            `Share ${listing.productEn} on WhatsApp`,
          )}
        />
        {dir && (
          <a
            href={dir}
            target="_blank"
            rel="noopener"
            aria-label={L(
              `${farm.farmerName} పొలానికి దారి`,
              `Directions to ${farm.farmerName}'s farm`,
            )}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg shadow-md"
          >
            🧭
          </a>
        )}
      </div>
      {farm.hidePhone && <NumberHiddenNote className="mt-2" />}
      <div
        className="mt-2.5 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Per-crop owner requests (sold out / back in stock, edit,
            delete) — WhatsApp links to the admin only; they never
            change the listing in the app (see listingRequestUrl). */}
        <ListingRequestActions listing={listing} />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenFarm(farm.id);
          }}
          aria-label={L(
            `${farm.farmerName} పొలంలో అన్నీ చూడండి`,
            `See everything at ${farm.farmerName}'s farm`,
          )}
          className="text-right text-sm font-bold text-[var(--accent)]"
        >
          {L("ఈ పొలంలో అన్నీ చూడండి →", "See everything at this farm →")}
        </button>
      </div>
    </article>
  );
}

/**
 * One card for a place that has NO listings in the current view — e.g.
 * a Rythu Bazaar whose prices aren't posted yet. Every place on the
 * map MUST have its own card in the sheet: without one, tapping that
 * place's pin scrolled nowhere and the sheet kept showing the only
 * cards it had (MVP's listing cards), so every pin seemed to "open
 * MVP". This card carries the place's own name, market label, place,
 * phone and its own page link — never another place's listings.
 */
function PlaceCard({
  farm,
  selected,
  distanceKm,
  onSelectFarm,
  onOpenFarm,
  className,
}: {
  farm: Farm;
  selected: boolean;
  distanceKm: number | null;
  onSelectFarm: (farmId: string) => void;
  onOpenFarm: (farmId: string) => void;
  className?: string;
}) {
  const { lang, L } = useLang();
  const dir = directionsUrl(farm);
  const market = isMarketFarm(farm);
  return (
    <article
      data-farm-card={farm.id}
      onClick={() => onSelectFarm(farm.id)}
      className={`cursor-pointer rounded-[1.75rem] bg-[var(--surface)] p-3 shadow-[0_12px_32px_rgb(0_0_0/0.20)] ring-1 ring-black/5 transition-transform duration-200 ${
        selected ? "map-selected scale-[1.02]" : ""
      } ${className ?? ""}`}
    >
      <div className="flex gap-3">
        {farm.farmPhotoUrl ? (
          <img
            src={farm.farmPhotoUrl}
            alt={L(
              `${locationLine(farm, lang)} లో ${farm.farmerName}`,
              `${farm.farmerName} in ${locationLine(farm, lang)}`,
            )}
            className="h-[104px] w-[104px] shrink-0 rounded-[1.25rem] object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-[1.25rem] bg-[var(--surface-alt)]">
            <span aria-hidden className="text-5xl">
              {market ? "🏪" : "🌾"}
            </span>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-display truncate text-lg font-bold leading-tight text-[var(--text)]">
            {farm.farmerName}
            <VerifiedTick farm={farm} />
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <VerifiedPill farm={farm} />
            {market && (
              <span className="shrink-0 rounded-full bg-[#e8f5e9] px-2.5 py-1 text-xs font-bold text-[#14532d] ring-1 ring-[#14532d]/25">
                {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
              </span>
            )}
            {market ? (
              <NoPricesBadge />
            ) : (
              <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold text-[var(--dim)] ring-1 ring-black/5">
                {L("ఇంకా ఏ వస్తువులూ పెట్టలేదు", "No listings yet")}
              </span>
            )}
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-[var(--dim)]">
            📍{" "}
            {distanceKm !== null
              ? formatDistance(distanceKm, lang)
              : locationLine(farm, lang)}
          </p>
          {farm.hidePhone ? (
            <NumberHiddenNote className="mt-1" />
          ) : hasPhone(farm) ? (
            <p className="mt-1 truncate text-sm font-semibold text-[var(--dim)]">
              📞 {farm.phone}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {farm.hidePhone ? (
          <WhatsAppMainButton farm={farm} />
        ) : hasPhone(farm) ? (
          <>
            <a
              href={`tel:+91${farm.phone}`}
              aria-label={L(
                `${farm.farmerName} కు కాల్ చేయండి`,
                `Call ${farm.farmerName}`,
              )}
              className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-3 text-center text-base font-extrabold text-white shadow-md"
            >
              {L("📞 కాల్ చేయి", "📞 Call")}
            </a>
            <a
              href={whatsappUrl(farm.phone, lang)}
              target="_blank"
              rel="noopener"
              aria-label={L(
                `${farm.farmerName} కు WhatsApp చేయండి`,
                `WhatsApp ${farm.farmerName}`,
              )}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] shadow-md"
            >
              <WhatsAppGlyph size={20} color="#ffffff" />
            </a>
          </>
        ) : null}
        <ShareButton
          href={placeShareUrl(farm, lang)}
          label={L(
            `${farm.farmerName} ను WhatsApp లో పంచుకోండి`,
            `Share ${farm.farmerName} on WhatsApp`,
          )}
        />
        {dir && (
          <a
            href={dir}
            target="_blank"
            rel="noopener"
            aria-label={L(
              `${farm.farmerName} కు దారి`,
              `Directions to ${farm.farmerName}`,
            )}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg shadow-md"
          >
            🧭
          </a>
        )}
      </div>
      {market && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 ring-1 ring-black/5"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="min-w-0 text-[13px] font-bold text-[var(--text)]">
            {L(
              "ఇక్కడ ధర పెట్టిన మొదటి వారు మీరే అవ్వండి",
              "Be the first to post a price here",
            )}
          </p>
          <a
            href={whatsappPostUrl(lang)}
            target="_blank"
            rel="noopener"
            aria-label={L(
              `${farm.farmerName} కోసం WhatsApp లో ధర పెట్టండి`,
              `Post a price for ${farm.farmerName} on WhatsApp`,
            )}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
          >
            <WhatsAppGlyph size={15} color="#25d366" />
            {L("WhatsApp లో పెట్టండి", "Post on WhatsApp")}
          </a>
        </div>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenFarm(farm.id);
        }}
        aria-label={L(
          `${farm.farmerName} పేజీ చూడండి`,
          `See ${farm.farmerName}'s page`,
        )}
        className="mt-2 w-full text-right text-sm font-bold text-[var(--accent)]"
      >
        {market
          ? L("ఈ మార్కెట్ చూడండి →", "See this market →")
          : L("ఈ పొలం చూడండి →", "See this farm →")}
      </button>
    </article>
  );
}

/** "29 Nov 2026"-style label for an instant, on the farm's clock. */
function dayLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

/**
 * Last-loaded home payload, cached in the browser so reopening the app
 * paints the map + pins instantly from the cache while Supabase refreshes
 * in the background — no hero/loading screen flash. The cache is only a
 * paint seed: it is marked stale on read (initialDataUpdatedAt 0), so the
 * live fetch always runs and silently replaces it. One entry per search
 * term; a corrupt or oversized entry is simply ignored.
 */
const HOME_CACHE_PREFIX = "farm-direct-andhra-home:";

function readHomeCache(search: string): ListingsResponse | undefined {
  try {
    const raw = localStorage.getItem(HOME_CACHE_PREFIX + search);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as ListingsResponse;
    if (
      !parsed ||
      !Array.isArray(parsed.listings) ||
      !Array.isArray(parsed.farms) ||
      typeof parsed.totalFarms !== "number"
    )
      return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function writeHomeCache(search: string, data: ListingsResponse): void {
  try {
    localStorage.setItem(HOME_CACHE_PREFIX + search, JSON.stringify(data));
  } catch {
    /* storage full/blocked — the cache is best-effort only */
  }
}

/**
 * Session memory for the sheet's expanded Rythu Bazaar row: the id of
 * the one market whose prices are expanded inline in its row, or null
 * when every row is collapsed (the default). Module-level on purpose:
 * HomeView unmounts on every tab switch, and the user's expand choice
 * must survive that (and sheet close/reopen) for the whole session.
 */
let expandedBazaarMemory: string | null = null;

// Sort order for the merged crop-comparison list ("Nearest" /
// "Lowest price"), remembered for the session the same way as
// expandedBazaarMemory — a tab switch must not reset it.
type CompareSort = "nearest" | "price";
let compareSortMemory: CompareSort = "nearest";

function HomeView({
  goSell,
  goFarm,
  searchText,
  onSearchTextChange,
  focusFarmId,
  onFocusConsumed,
}: {
  goSell: () => void;
  goFarm: (farmId: string) => void;
  /** Search text shared with the crop catalogue, so a crop
   * picked there opens the map already filtered to the same farms. */
  searchText: string;
  onSearchTextChange: (value: string) => void;
  /** A farm tapped in a list tab: select it on the map once it loads. */
  focusFarmId: string | null;
  onFocusConsumed: () => void;
}) {
  const { lang, L } = useLang();
  const [search, setSearch] = useState(searchText.trim());
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  // A pin tap can be trailed by the map's own background-click
  // deselect for the SAME tap (the marker click bubbles to the map
  // and MapLibre fires a map click too): the trailing null would
  // clear the selection the tap just set — the first tap opens the
  // sheet but loses its highlight, and only a second tap (selection
  // null → id again) sticks. A deselect that arrives within a beat
  // of a pin select is ignored; a real background tap to dismiss
  // still clears, just not in that first beat.
  const lastPinSelectAt = useRef(0);
  // Bumped on EVERY pin tap, even for the same farm: a repeat tap
  // is otherwise a complete React no-op (same selectedFarmId, same
  // sheet level) with no way to re-run the highlight/scroll pass.
  const [selectNonce, setSelectNonce] = useState(0);
  const [selectSignal, setSelectSignal] = useState<{
    index: number;
    nonce: number;
  } | null>(null);
  const [buyerPos, setBuyerPos] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [nearMe, setNearMe] = useState(false);
  // Auto-locate framing: set ONCE, when the opening location request
  // succeeds AND a market is near the viewer (see the framing effect
  // below). It is the camera centre/zoom only — the blue dot still
  // comes from buyerPos via mapPlaces, so the dot never sits at a
  // framing centre that isn't the viewer. Ranked below a manual
  // locate-me tap and below "See on map" in mapView, and cleared by
  // a search or a bazaar-row tap like userView is.
  const [autoView, setAutoView] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
  } | null>(null);
  // True only while the automatic opening location request is in
  // flight — the map pill then explains WHY the app is asking
  // (closest prices first) instead of just spinning. Never set on
  // failure: a denied / failed automatic attempt falls back silently
  // to the Vizag cluster, with no error pill and no re-prompt.
  const [autoLocatePending, setAutoLocatePending] = useState(false);
  // One-shot guards for the automatic attempt (StrictMode mounts
  // twice in dev; the session flag also covers a remount): the
  // browser must never be asked twice in one visit.
  const autoLocateTriedRef = useRef(false);
  const autoFramedRef = useRef(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  // Bottom sheet, two stages only: "open" (the expanded sheet — farm
  // cards, capped below full screen) and "closed" (the sheet slid
  // fully away; only a slim tab above the bottom nav remains, reading
  // "Fresh farms • N farms • M markets ⌃", so the map stays clear).
  // Default is closed: one tap on the tab opens the sheet, one ✕ (or a
  // drag down, or a tap on the header) closes it — no middle stage.
  const [sheetLevel, setSheetLevel] = useState<"open" | "closed">("closed");
  const sheetExpanded = sheetLevel === "open";
  const bazaarRef = useRef<HTMLDivElement | null>(null);
  const setSheetExpanded = (v: boolean | ((prev: boolean) => boolean)) => {
    setSheetLevel((prev) => {
      const prevExpanded = prev === "open";
      const next = typeof v === "function" ? v(prevExpanded) : v;
      return next ? "open" : "closed";
    });
  };
  // "Locate me" override: set only when the user taps the locate button.
  // The default view NEVER centres on the device location.
  const [userView, setUserView] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  // "See on map" override: set only by a bazaar-row tap (a price row
  // inside an expanded market, or its "See on map" button). It
  // centres the map on that one market at street level. This state has
  // to exist because the map control's selectPlace only highlights a
  // pin — it never moves the camera — so a row tap that merely
  // selected the pin appeared to do nothing, and for a market outside
  // the default framing (Patamata, in Vijayawada) not even the
  // highlight was on screen. Cleared when a real search reframes the
  // map (see the search effect below); locate-me still wins over it.
  const [focusView, setFocusView] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  // Locate-me feedback: locBusy drives the button spinner + the
  // "Finding your location…" pill on the map; locError is a REASON code
  // (rendered through L() so it follows the EN/TE toggle) — a failed tap
  // must never be silent, especially on the http pilot site where
  // browsers block geolocation outright.
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<
    "insecure" | "denied" | "timeout" | "unavailable" | "unsupported" | null
  >(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  // Auto-locate on open, ONCE per session: ask the browser for the
  // viewer's location so the map opens on the prices near THEM, not
  // on Vizag for everyone. The browser shows its own permission
  // prompt; the map pill (autoLocatePending) explains why in the
  // meantime. On success the sheet also switches to nearest-first
  // (nearMe) and the cards show distances — buyerPos already drives
  // both. On ANY failure the attempt is silent: no error pill, no
  // re-prompt, the map simply opens on the Vizag cluster as before,
  // and the 🎯 button still lets the viewer retry by hand (where a
  // failure DOES get its honest reason). Skipped outright on the
  // plain-http pilot site — browsers block geolocation there before
  // any prompt, so asking would be a dead prompt — and skipped when
  // the browser has no geolocation at all.
  useEffect(() => {
    if (autoLocateTriedRef.current) return;
    autoLocateTriedRef.current = true;
    try {
      if (sessionStorage.getItem("farmnest-auto-locate-tried")) return;
      sessionStorage.setItem("farmnest-auto-locate-tried", "1");
    } catch {
      // Storage unavailable — the ref still guards this mount.
    }
    if (typeof window !== "undefined" && window.isSecureContext === false)
      return;
    if (!("geolocation" in navigator)) return;
    setAutoLocatePending(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuyerPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setNearMe(true);
        setAutoLocatePending(false);
      },
      () => {
        // Silent fallback — see the comment above.
        setAutoLocatePending(false);
      },
      { timeout: 10000, maximumAge: 60000 },
    );
    // Runs once on mount by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const query = useQuery({
    queryKey: ["listings", { search }],
    queryFn: () => listListings({ search, limit: 300 }),
    // Paint instantly from the browser cache on open (see readHomeCache);
    // updatedAt 0 marks it stale so Supabase refreshes in the background
    // and the pins update silently — never a full-screen swap.
    initialData: () => readHomeCache(search),
    initialDataUpdatedAt: 0,
  });

  // Keep the cache warm with every fresh payload for the next open.
  useEffect(() => {
    if (query.data && query.isSuccess) writeHomeCache(search, query.data);
  }, [query.data, query.isSuccess, search]);

  // Bazaar price data: the UNFILTERED listing set (same listListings
  // source the farm cards read — never a second copy of the prices).
  // The Rythu Bazaar rows in the sheet expand to show these listings
  // inline, so the prices stay whole even when no individual farmer
  // has posted, and they stay whole while a crop search filters the
  // cards above them. When the search is empty this is the very same
  // query key as the main query above, so React Query serves both
  // from one fetch.
  const boardQuery = useQuery({
    queryKey: ["listings", { search: "" }],
    queryFn: () => listListings({ search: "", limit: 300 }),
    initialData: () => readHomeCache(""),
    initialDataUpdatedAt: 0,
  });
  // Which Rythu Bazaar row is expanded to show its prices inline —
  // an accordion: at most one market open at a time, expanding one
  // collapses the previous. Remembered for the session via
  // expandedBazaarMemory so a tab switch doesn't reset it.
  const [expandedBazaarId, setExpandedBazaarIdState] = useState<
    string | null
  >(() => expandedBazaarMemory);
  const setExpandedBazaar = (id: string | null) => {
    expandedBazaarMemory = id;
    setExpandedBazaarIdState(id);
  };
  // Which expanded markets show their FULL price list (past the
  // first 4 rows) — tracked per market.
  const [bazaarShowAll, setBazaarShowAll] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const toggleBazaarShowAll = (farmId: string) =>
    setBazaarShowAll((prev) => {
      const next = new Set(prev);
      if (next.has(farmId)) next.delete(farmId);
      else next.add(farmId);
      return next;
    });
  // A bazaar-row tap that must first clear an active search: the
  // tapped market is selected on the map as soon as it appears in
  // the (unfiltered) pin set — see the effect beside focusFarmId.
  const [boardFocusId, setBoardFocusId] = useState<string | null>(null);
  // Crop focus for the map: set ONLY by a "See on map" tap that
  // carries a crop — a price-comparison row, or a single price row
  // inside an expanded market. It names the exact listing the buyer
  // was comparing, so after the sheet closes and the search clears,
  // that place's pin still stands for THAT crop (its price pill reads
  // e.g. "Tomato ₹32/kg") instead of falling back to whatever listing
  // the unfiltered list happens to put first. Cleared by a bare
  // market-row "See on map", by a new search, or by the buyer
  // selecting a different farm.
  const [mapCropFocus, setMapCropFocus] = useState<{
    farmId: string;
    listingId: string;
  } | null>(null);

  const listings = useMemo(
    // Both cities reach the cards, the comparison and the map —
    // Hyderabad is a section on the same page now, not a hidden
    // city (see farmCity in data.ts). The crop comparison lists
    // both cities together in ONE flat list, but the two sides are
    // never RANKED against each other (retail vs Agmarknet modal):
    // no "Cheapest" badge, no price gap — each row carries its own
    // city, price type and date instead.
    () => query.data?.listings ?? [],
    [query.data],
  );
  const today = query.data?.today ?? "";

  /** Farms that have at least one (matching) listing. */
  const listingFarms = useMemo(() => {
    const seen = new Map<string, Farm>();
    for (const l of listings) if (!seen.has(l.farm.id)) seen.set(l.farm.id, l.farm);
    return [...seen.values()];
  }, [listings]);

  /**
   * Every place that gets a pin and counts in the sheet header: ALL
   * farms/markets from the data layer, including the Rythu Bazaars
   * with no listings yet — a place must never vanish from the map just
   * because it has nothing posted (that bug hid 11 of the 12 bazaars
   * and left the count at "1 farm"). Falls back to the farms behind
   * the listings while the fuller list is still loading.
   */
  const farms = useMemo(() => {
    const all = query.data?.farms;
    const base = all && all.length > 0 ? all : listingFarms;
    // Only places with REAL coordinates get a pin, a place in the
    // count and a spot in the map framing. A farm posted without a
    // location stays in the crop lists (its cards carry its village
    // text) but is never placed on the map at a made-up point.
    // Hyderabad's markets get pins like every other market.
    return base.filter(
      (f): f is Farm & { lat: number; lng: number } =>
        farmCoords(f) !== null,
    );
  }, [query.data, listingFarms]);

  /** Sheet/header count that calls markets markets, not farms. */
  const placesCountLabel = (list: Farm[]): string => {
    const markets = list.filter(isMarketFarm).length;
    const onlyFarms = list.length - markets;
    if (markets === 0) return L(`${onlyFarms} పొలాలు`, `${onlyFarms} farms`);
    if (onlyFarms === 0)
      return L(`${markets} మార్కెట్లు`, `${markets} markets`);
    return L(
      `${onlyFarms} పొలాలు · ${markets} మార్కెట్లు`,
      `${onlyFarms} farms · ${markets} markets`,
    );
  };

  /**
   * The markets WITH prices, for the bazaar rows' inline price lists:
   * EVERY Rythu Bazaar that has listings in the unfiltered data,
   * grouped by market and ordered most-prices-first (MVP's 10 items
   * ahead of Patamata's 2). Prices are read straight off those
   * listing rows — a row's prices and the farm cards can never
   * disagree, because they are the same rows. Each market carries
   * its OWN price-list date (see marketPriceDate): MVP's list is
   * dated 28 Nov 2026, Patamata's 24 Nov 2026 — never one global
   * date stamped on both, never one market's prices on another.
   */
  const boardMarkets = useMemo(() => {
    const all = boardQuery.data?.listings ?? [];
    const byFarm = new Map<string, { farm: Farm; items: Listing[] }>();
    for (const l of all) {
      if (!isMarketFarm(l.farm)) continue;
      const entry = byFarm.get(l.farm.id);
      if (entry) entry.items.push(l);
      else byFarm.set(l.farm.id, { farm: l.farm, items: [l] });
    }
    return [...byFarm.values()].sort(
      (a, b) => b.items.length - a.items.length,
    );
  }, [boardQuery.data]);

  /** One market's date label: its recorded price-list date, else
   *  the day its newest price was posted (never another market's date). */
  const boardDateFor = (m: { farm: Farm; items: Listing[] }): string | null => {
    const known = marketPriceDate(m.farm, lang);
    if (known) return known;
    let newest = "";
    for (const l of m.items) if (l.createdAt > newest) newest = l.createdAt;
    return newest ? dayLabel(newest) : null;
  };

  // Crowd-correction agreement for the listings on screen: fetched
  // once per listing set (and again after a report is sent, via
  // correctionRefresh). A missing price_corrections table just yields
  // an empty map — the board never depends on it. The summary feeds
  // the "ready for review" flags on cards and rows.
  const [correctionSummary, setCorrectionSummary] =
    useState<CorrectionSummary>(new Map());
  const [correctionRefresh, setCorrectionRefresh] = useState(0);
  useEffect(() => {
    const ids = [
      ...new Set([
        ...listings.map((l) => l.id),
        ...(boardQuery.data?.listings ?? []).map((l) => l.id),
      ]),
    ];
    if (ids.length === 0) {
      setCorrectionSummary(new Map());
      return;
    }
    let cancelled = false;
    getCorrectionSummary(ids)
      .then((m) => {
        if (!cancelled) setCorrectionSummary(m);
      })
      .catch(() => {
        /* empty summary — board unaffected */
      });
    return () => {
      cancelled = true;
    };
  }, [listings, boardQuery.data, correctionRefresh]);

  /**
   * PRICE COMPARISON for the searched crop (user-approved): while a
   * crop search is active — typed in EN / TE / transliteration, or a
   * crop pill tapped — the sheet stops being sections and becomes
   * ONE flat list of every place selling that crop, markets AND
   * individual farmers together, BOTH cities in the same list (the
   * user asked for this directly, 2026-12-09: "just let it list all
   * markets"). Tomato is 6 rows: MVP, Patamata, Falaknuma,
   * Mehdipatnam, Erragadda, Saroornagar.
   *
   * Built from the SAME filtered listings the cards/pins already show
   * (no second copy of the prices), narrowed to listings whose
   * PRODUCT matches the search terms — the search also matches place
   * names, and a place search must not turn the sheet into a
   * "comparison" of everything that one place sells. Sold-out rows
   * are out (that place is not selling the crop right now). Grouped
   * by product + unit ONLY — never by city: a per-kg price is never
   * compared with a per-piece price, but a Vizag RETAIL price and a
   * Hyderabad Agmarknet MODAL price DO sit in the same list. One row
   * per place — a farm listing the same crop twice compares at its
   * cheapest offer. Null when no crop is selected, and the sheet
   * falls back to the farmers + bazaars sections.
   *
   * NO RANKING across the merged list (the user's own complaint,
   * 2026-12-09): the list mixes RETAIL prices, Agmarknet MODAL
   * prices, and different dates (MVP 9 Dec, Patamata 24 Nov,
   * Hyderabad 9 Dec), so a single "Cheapest" badge or price gap
   * would mislead — a ₹17 modal tomato against a ₹26 retail tomato
   * is not a ₹9 saving, it is two different kinds of price. The
   * rendering therefore shows NO badge and NO gap; each row instead
   * carries its own city, price type and date. Sorting is the
   * buyer's choice (compareSort, remembered for the session):
   * "Nearest" (default — nearest first when located, else the old
   * default of Vizag side first then Hyderabad, cheapest first
   * inside each side) or "Lowest price" (cheapest first across the
   * whole list — honest only because every row is labelled with its
   * price type and date).
   */
  /** Sort order for the merged comparison list, remembered for the
   *  session (see compareSortMemory above). */
  const [compareSort, setCompareSortState] = useState<CompareSort>(
    () => compareSortMemory,
  );
  const setCompareSort = (v: CompareSort) => {
    compareSortMemory = v;
    setCompareSortState(v);
  };

  const comparison = useMemo(() => {
    if (!search) return null;
    const terms = searchTerms(search);
    if (terms.length === 0) return null;
    const cropListings = listings.filter((l) => {
      if (l.soldOut) return false;
      const en = l.productEn.toLowerCase();
      const te = (l.productTe ?? "").toLowerCase();
      return terms.some((t) => en.includes(t) || te.includes(t));
    });
    if (cropListings.length === 0) return null;
    const groups = new Map<
      string,
      { rep: Listing; unit: Unit; rows: Listing[] }
    >();
    for (const l of cropListings) {
      // Grouped by product + unit ONLY — never by city. Both cities
      // share one flat list; the rows are never ranked against each
      // other (see the comment above), so no city split is needed.
      const key = `${l.productEn.trim().toLowerCase()}|${l.unit}`;
      const g = groups.get(key);
      if (g) g.rows.push(l);
      else groups.set(key, { rep: l, unit: l.unit as Unit, rows: [l] });
    }
    const located = nearMe && buyerPos !== null;
    const distOf = (l: Listing) =>
      distanceFrom(buyerPos, l.farm) ?? Number.POSITIVE_INFINITY;
    return [...groups.values()]
      .map((g) => {
        const byFarm = new Map<string, Listing>();
        for (const l of g.rows) {
          const prev = byFarm.get(l.farm.id);
          if (!prev || l.priceInr < prev.priceInr)
            byFarm.set(l.farm.id, l);
        }
        const rows = [...byFarm.values()];
        if (compareSort === "price") {
          // Cheapest first across the whole list — each row still
          // carries its own price type + date, so a modal ₹17 above
          // a retail ₹26 cannot be read as a saving.
          rows.sort((a, b) => a.priceInr - b.priceInr);
        } else if (located) {
          rows.sort(
            (a, b) => distOf(a) - distOf(b) || a.priceInr - b.priceInr,
          );
        } else {
          // No location: the old default — Vizag side first, then
          // Hyderabad, cheapest first inside each side.
          rows.sort(
            (a, b) =>
              (farmCity(a.farm) === "vizag" ? 0 : 1) -
                (farmCity(b.farm) === "vizag" ? 0 : 1) ||
              a.priceInr - b.priceInr,
          );
        }
        return { rep: g.rep, unit: g.unit, rows };
      })
      .sort((a, b) => b.rows.length - a.rows.length);
  }, [search, listings, compareSort, nearMe, buyerPos]);

  /**
   * Which city the viewer is nearest to, for ordering the two city
   * sections on the home sheet: "hyderabad" only when the viewer is
   * within 60 km of a Hyderabad market; otherwise the Vizag/AP side
   * — including denied / far-away viewers, who get Vizag first by
   * default.
   */
  const nearestCity: CitySide = useMemo(() => {
    if (!buyerPos) return "vizag";
    for (const f of farms) {
      if (!isHyderabadMarketFarm(f)) continue;
      const d = distanceFrom(buyerPos, f);
      if (d !== null && d <= 60) return "hyderabad";
    }
    return "vizag";
  }, [buyerPos, farms]);

  /**
   * Default map framing. With no location the map opens ON the places
   * themselves — never on the viewer's own device location. It frames
   * the cluster around the busiest place (the one with the most
   * listings — MVP Rythu Bazaar in the loaded data): every market
   * within 30 km of it fits on screen together at a city-level zoom,
   * so all eight Vizag bazaars (MVP, Gajuwaka, Narasimha Nagar,
   * Gopalapatnam, Kancharapalem, Seethammadhara, Pedda Waltair,
   * Madhurawada) are visible at once instead of the whole state
   * shrinking them into one blob because Tirupati and Guntur are also
   * in the data. Far-away places stay one zoom-out away.
   * Overrides, in order: a manual "locate me" tap (userView — the
   * only thing that centres exactly on the device, at street level),
   * then a bazaar-row "See on map" tap (focusView), then the
   * automatic opening framing (autoView — the viewer plus the markets
   * near them, set only when a market is actually near; see the
   * framing effect below). A search reframes on the matching farms
   * because it clears userView/focusView/autoView and shrinks the
   * farm set the default branch frames. With no places to frame, the
   * view falls back to Visakhapatnam, Andhra Pradesh.
   */
  const mapView = useMemo(() => {
    if (userView) return { center: userView, zoom: 15 };
    // A bazaar-row "See on map" tap centres on that market alone —
    // the only framing in which a far-away market (Patamata) is
    // actually on screen after the tap.
    if (focusView) return { center: focusView, zoom: 15 };
    // Automatic opening framing (viewer + nearby markets), when the
    // opening location request found a market near the viewer.
    if (autoView) return autoView;
    const firstFarm = farms[0];
    if (!firstFarm)
      return { center: { lat: 17.6868, lng: 83.2185 }, zoom: 11 };
    let anchor = firstFarm;
    let anchorListings = -1;
    for (const f of farms) {
      const n = listings.reduce(
        (c, l) => (l.farm.id === f.id ? c + 1 : c),
        0,
      );
      if (n > anchorListings) {
        anchorListings = n;
        anchor = f;
      }
    }
    const cluster = farms.filter((f) => haversineKm(anchor, f) <= 30);
    const frame = cluster.length > 0 ? cluster : [anchor];
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const f of frame) {
      minLat = Math.min(minLat, f.lat);
      maxLat = Math.max(maxLat, f.lat);
      minLng = Math.min(minLng, f.lng);
      maxLng = Math.max(maxLng, f.lng);
    }
    // The centre is biased a few percent of the cluster's latitude
    // span NORTH of the bbox middle: every pin then renders that much
    // further DOWN the screen, so the north-east-most pin (Madhurawada
    // in the Vizag cluster) clears the map's zoom/compass control,
    // which hangs at the top-right below the top stack. The bias is
    // small enough that the south-west-most pin still stays clear of
    // the bottom sheet tab and the bottom nav.
    const center = {
      lat: (minLat + maxLat) / 2 + (maxLat - minLat) * 0.09,
      lng: (minLng + maxLng) / 2,
    };
    // Ground spread in degrees (longitude degrees shrink with latitude),
    // floored so two farms a few metres apart still get a street-level
    // zoom where both 64px pins sit side by side instead of stacking.
    const spread = Math.max(
      maxLat - minLat,
      (maxLng - minLng) * Math.cos((center.lat * Math.PI) / 180),
      0.00004,
    );
    const zoom = Math.min(
      19,
      Math.max(5, Math.floor(Math.log2(340 / spread))),
    );
    return { center, zoom };
  }, [farms, listings, userView, focusView, autoView]);

  // Auto framing, decided ONCE when the opening position AND the
  // farms are both known (whichever lands last): if a market is
  // within 60 km of the viewer, frame the viewer together with
  // those nearby markets — the same bbox/zoom maths as the default
  // framing, clamped to zoom 10–15 so it always feels local and
  // never tighter than street level. If NO market is near (a viewer
  // in Toronto, say), set nothing: the default Vizag-cluster
  // framing stands, so the map is never an empty patch of ocean
  // with one blue dot — and the sheet still sorts nearest-first
  // with distances (buyerPos + nearMe), so the nearest markets are
  // reachable with their distances shown. Skipped outright when the
  // viewer has already taken the camera (a locate-me tap, a "See on
  // map" tap, or an active search) — an automatic guess must never
  // fight an explicit one.
  useEffect(() => {
    if (!buyerPos || autoFramedRef.current || farms.length === 0) return;
    autoFramedRef.current = true;
    if (userView || focusView || search) return;
    const NEAR_KM = 60;
    const near = farms.filter(
      (f) => haversineKm(buyerPos, f) <= NEAR_KM,
    );
    if (near.length === 0) return;
    const pts = [buyerPos, ...near];
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of pts) {
      minLat = Math.min(minLat, p.lat);
      maxLat = Math.max(maxLat, p.lat);
      minLng = Math.min(minLng, p.lng);
      maxLng = Math.max(maxLng, p.lng);
    }
    const center = {
      lat: (minLat + maxLat) / 2 + (maxLat - minLat) * 0.09,
      lng: (minLng + maxLng) / 2,
    };
    const spread = Math.max(
      maxLat - minLat,
      (maxLng - minLng) * Math.cos((center.lat * Math.PI) / 180),
      0.00004,
    );
    const zoom = Math.min(
      15,
      Math.max(
        10,
        Math.floor(Math.log2(340 / spread)),
      ),
    );
    setAutoView({ center, zoom });
  }, [buyerPos, farms, userView, focusView, search]);

  // A new search reframes on the matching farms — drop any locate-me
  // override so the filtered pins are what the user sees. The bazaar
  // focus view yields to a real search too, but NOT to the search
  // being cleared: showBoardOnMap clears an active search itself
  // before focusing, and that clear must not cancel the focus it
  // just set. The automatic opening framing yields the same way.
  useEffect(() => {
    setUserView(null);
    setAutoView(null);
    setLocError(null);
    if (search) {
      setFocusView(null);
      // A new crop search supersedes an older "See on map" crop
      // focus — the pins now stand for the new search's listings.
      // (The clear-to-empty that showBoardOnMap itself performs
      // does NOT clear the focus it just set: this branch only runs
      // for a non-empty search.)
      setMapCropFocus(null);
    }
  }, [search]);

  const places: MapFarmPlace[] = useMemo(() => {
    // The single freshest farm (newest listing, posted within the last
    // day) gets the pulsing glow pin + "posted … ago" label.
    let freshest: { farmId: string; at: string } | null = null;
    for (const l of listings) {
      if (!freshest || l.createdAt > freshest.at)
        freshest = { farmId: l.farmId, at: l.createdAt };
    }
    const freshestIsFresh =
      freshest !== null &&
      Date.now() - new Date(freshest.at).getTime() < 24 * 3_600_000;
    return farms.map((f) => {
      const farmListings = listings.filter((l) => l.farm.id === f.id);
      // The pin stands for ONE listing — the place's first (freshest
      // available) one. The face photo, crop badge, initial AND the
      // price pill all come from that same listing, so a pin can never
      // wear another crop's price (the MVP pin showed the ₹16 potato
      // price under a tomato badge; the tomato it stood for is ₹32).
      // A place with no listings gets NO price pill at all.
      // Crop focus wins over the first listing: a "See on map" tap
      // from a comparison / price row names the ONE listing the
      // buyer was looking at, and this pin must keep standing for
      // that listing — its photo, crop badge, initial and price —
      // even after the tap clears the search and the unfiltered
      // list would put a different crop first (the MVP pin landing
      // wearing a beans price instead of the compared Tomato ₹32).
      const focus =
        mapCropFocus && mapCropFocus.farmId === f.id
          ? (farmListings.find((l) => l.id === mapCropFocus.listingId) ??
            (boardQuery.data?.listings ?? []).find(
              (l) => l.id === mapCropFocus.listingId,
            ))
          : undefined;
      const rep = focus ?? farmListings[0];
      const market = isMarketFarm(f);
      const latestAt = farmListings.reduce(
        (m, l) => (l.createdAt > m ? l.createdAt : m),
        "",
      );
      const isFresh =
        freshestIsFresh && freshest !== null && freshest.farmId === f.id;
      return {
        label: `${f.farmerName}, ${locationLine(f, lang)}`,
        locality: f.village || undefined,
        region: f.district || "Andhra Pradesh",
        lat: f.lat,
        lng: f.lng,
        photoUrl: f.farmPhotoUrl ?? rep?.photoUrl ?? null,
        priceLabel: rep
          ? focus
            ? // The focused pin names the crop as well as its price —
              // "Tomato ₹32/kg" — so the buyer lands on the bazaar
              // seeing the exact price they were comparing.
              `${productName(rep, lang)} ₹${rep.priceInr.toLocaleString("en-IN")}/${unitPer(rep.unit as Unit, lang)}`
            : `₹${rep.priceInr.toLocaleString("en-IN")}/${unitPer(rep.unit as Unit, lang)}`
          : undefined,
        emoji: rep
          ? productEmoji(rep.productEn)
          : market
            ? "🏪"
            : undefined,
        initial: (lang === "en"
          ? (rep?.productEn ?? rep?.productTe ?? f.farmerName)
          : (rep?.productTe ?? rep?.productEn ?? f.farmerName)
        ).charAt(0),
        hot: farmListings.some((l) => l.availableToday && !l.soldOut),
        dim:
          farmListings.length > 0 &&
          farmListings.every((l) => l.soldOut),
        online: farmListings.some((l) => l.availableToday && !l.soldOut),
        // No listings at all → the muted "no data yet" pin treatment,
        // so an empty market never looks like one with prices.
        empty: farmListings.length === 0,
        fresh: isFresh,
        freshLabel:
          isFresh && latestAt
            ? L(`${timeAgo(latestAt, lang)} పెట్టారు`, `Posted ${timeAgo(latestAt, lang)}`)
            : undefined,
      };
    });
  }, [farms, listings, lang, L, mapCropFocus, boardQuery.data]);

  /**
   * What the map actually renders: the farm pins, plus — whenever
   * the viewer's position is known (automatic opening request,
   * manual locate-me tap, or "Near me") — the viewer's own blue dot
   * appended LAST, so farm indices (pin tap → farm) never shift.
   * Tapping the dot resolves to no farm and is ignored by
   * handleMapSelect. The dot keys off buyerPos, not userView: the
   * automatic framing never sets userView, and the dot must still
   * show where the viewer is.
   */
  const mapPlaces = useMemo<MapFarmPlace[]>(() => {
    if (!buyerPos) return places;
    return [
      ...places,
      {
        label: L("మీరు ఇక్కడ ఉన్నారు", "You are here"),
        region: "Andhra Pradesh",
        lat: buyerPos.lat,
        lng: buyerPos.lng,
        userDot: true,
      },
    ];
  }, [places, buyerPos, L]);

  const sortedListings = useMemo(() => {
    if (!nearMe || !buyerPos) return listings;
    // Farms with no real location have no distance — they sort last
    // rather than measuring from an invented point.
    const dist = (f: Farm) =>
      distanceFrom(buyerPos, f) ?? Number.POSITIVE_INFINITY;
    return [...listings].sort((a, b) => dist(a.farm) - dist(b.farm));
  }, [listings, nearMe, buyerPos]);

  const isEmptyMarket = !query.isPending && !query.error && (query.data?.totalFarms ?? 0) === 0;
  /**
   * Immersive map stage: full-screen map, floating chrome, bottom
   * carousel. The stage is ALSO the first screen while the first fetch
   * is in flight (and when it failed with nothing cached): the map
   * shell — search bar, crop pills, bottom sheet — renders immediately
   * with a small loading / retry note floating on the map area, so
   * opening the app never flashes the hero + "Loading fresh produce…"
   * page before swapping to the map.
   */
  const stage =
    !mapUnavailable &&
    (places.length > 0 || query.isPending || (query.isError && !query.data));

  /** The DOM node for a place's card/row — in the farmers carousel,
   *  in a bazaar section's rows, or in a comparison row. Null when it
   *  isn't rendered (yet). The selection-scroll poll below uses
   *  these so it can check the row is actually on screen. */
  const findFarmRow = (farmId: string): Element | null =>
    listRef.current?.querySelector(`[data-farm-card="${farmId}"]`) ??
    bazaarRef.current?.querySelector(`[data-farm-card="${farmId}"]`) ??
    null;

  /** The DOM node for one price row inside an expanded bazaar row —
   *  null when the market is collapsed or the comparison view is
   *  showing instead (comparison rows carry no data-listing-row). */
  const findListingRow = (listingId: string): Element | null =>
    bazaarRef.current?.querySelector(
      `[data-listing-row="${listingId}"]`,
    ) ?? null;

  // When the selection lands on a Rythu Bazaar (a pin tap, a list
  // handoff), expand that market's own row so its prices are on
  // screen, then scroll to the row once it has rendered. Guarded per
  // selection: if the user then collapses the row by hand while that
  // market stays selected, it stays collapsed.
  const autoExpandedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedFarmId) return;
    if (autoExpandedFor.current === selectedFarmId) return;
    const farm = farms.find((f) => f.id === selectedFarmId);
    if (!farm || !isMarketFarm(farm)) return;
    autoExpandedFor.current = selectedFarmId;
    if (expandedBazaarMemory !== selectedFarmId)
      setExpandedBazaar(selectedFarmId);
    // Scrolling to the row lives in the selection-scroll effect
    // below, which waits until the sheet is actually open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFarmId, farms]);

  // Scroll the selected place's row into view — but ONLY once the
  // sheet is open, and only when the row is actually in the DOM and
  // actually visible in the sheet. The old code fired scrollIntoView
  // once at 90 ms and once at 420 ms: the 90 ms pass ran while the
  // sheet was still grid-rows-[0fr] (content height ~0, a no-op),
  // and the 420 ms pass was a single shot — a refetch, a remount, or
  // the selection being cleared (see lastPinSelectAt above) cancelled
  // it via this effect's cleanup, and a second tap on the same pin
  // was a React no-op, so nothing ever retried. The first pin tap
  // opened the sheet with no highlighted row; only a second tap
  // recovered it. This loop instead polls until the row is on screen
  // (bounded ~2 s), so transition timing, late renders and restarts
  // can't lose it. Instant scrolling: a smooth scroll started while
  // the sheet is still opening targets a layout that is still moving
  // and ends short. Stops the moment the row is visible, so it never
  // fights a scroll the buyer makes afterwards.
  useEffect(() => {
    if (!selectedFarmId || !sheetExpanded) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ticks = 0;
    const tick = () => {
      if (cancelled) return;
      ticks += 1;
      const focus = mapCropFocus;
      const el =
        (focus && focus.farmId === selectedFarmId
          ? findListingRow(focus.listingId)
          : null) ?? findFarmRow(selectedFarmId);
      if (el) {
        const container = el.closest("[data-sheet-scroll]");
        const r = el.getBoundingClientRect();
        const c = container?.getBoundingClientRect();
        const visible =
          !!c && r.top >= c.top - 4 && r.bottom <= c.bottom + 4;
        if (visible) return; // on screen — done, no more polling
        el.scrollIntoView({ block: "nearest", behavior: "auto" });
      }
      // Row not rendered yet (market accordion still opening) or
      // still moving with the sheet transition — try again shortly.
      if (ticks < 16) timer = setTimeout(tick, 120);
    };
    timer = setTimeout(tick, 60);
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
    // selectNonce: a repeat pin tap re-runs the pass even for the
    // same farm. find* helpers are stable enough for this handoff.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFarmId, sheetExpanded, farms, mapCropFocus, selectNonce]);

  const handleMapSelect = (index: number | null) => {
    if (index === null) {
      // Trailing deselect for a pin tap just made — ignore it (see
      // lastPinSelectAt above). A genuine background tap to dismiss
      // the selection still clears it, just not in that first beat.
      if (Date.now() - lastPinSelectAt.current < 600) return;
      setSelectedFarmId(null);
      return;
    }
    const farm = farms[index];
    if (!farm) return;
    lastPinSelectAt.current = Date.now();
    setSelectNonce((n) => n + 1);
    setSelectedFarmId(farm.id);
    // A pin tap should reveal that farm's card — open the sheet for it.
    // Scrolling to the row is the selection-scroll effect's job: it
    // waits until the sheet is actually open.
    setSheetExpanded(true);
    // A tap on any OTHER farm ends the crop focus: that farm's pin
    // goes back to standing for its own first listing.
    const focus = mapCropFocus;
    if (focus && focus.farmId !== farm.id) setMapCropFocus(null);
  };

  const handleCardSelect = (farmId: string) => {
    // Only records the selection — the effect below turns it into a
    // map select signal at the farm's CURRENT pin index.
    setSelectedFarmId(farmId);
  };

  // The pin index for the current selection, re-issued whenever the
  // pin set changes under it. A "See on map" tap fires while the
  // FILTERED pin set is on screen, but the tap itself clears the
  // search, swapping in the unfiltered pin set a moment later and
  // shifting every index — an index captured at tap time then
  // selects the WRONG pin after the map remounts (or nothing at
  // all). Re-issuing from the selection here makes the highlight
  // follow the FARM across that swap, so the landed pin is the
  // bazaar the buyer actually tapped.
  const issuedSelectRef = useRef<{ farmId: string; index: number } | null>(
    null,
  );
  useEffect(() => {
    if (!selectedFarmId) {
      issuedSelectRef.current = null;
      return;
    }
    const index = farms.findIndex((f) => f.id === selectedFarmId);
    if (index < 0) return;
    const last = issuedSelectRef.current;
    if (last && last.farmId === selectedFarmId && last.index === index)
      return;
    issuedSelectRef.current = { farmId: selectedFarmId, index };
    setSelectSignal({ index, nonce: Date.now() });
  }, [selectedFarmId, farms]);

  // Arriving from a list tab with a farm tapped: select that farm's pin
  // and scroll its card into view as soon as the farms have loaded.
  useEffect(() => {
    if (focusFarmId === null) return;
    const index = farms.findIndex((f) => f.id === focusFarmId);
    if (index < 0) return;
    setSelectedFarmId(focusFarmId);
    setSelectSignal({ index, nonce: Date.now() });
    setSheetExpanded(true);
    // Scrolling to the row is the selection-scroll effect's job —
    // it waits until the sheet is actually open.
    onFocusConsumed();
    // handleCardSelect/onFocusConsumed are stable enough for this one-shot handoff.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFarmId, farms]);

  // Bazaar row → map: tapping a price row (or "See on map") closes
  // the sheet, CENTRES the map on that market (focusView — the camera
  // move selectPlace cannot do) and selects its pin. If a crop search
  // is filtering the map, it is cleared first and the selection lands
  // as soon as the market appears in the unfiltered pin set.
  // A tap that carries a crop (a comparison row, or one price row in
  // an expanded market) also passes its LISTING: the crop focus makes
  // the landed pin stand for that exact crop and price (see the
  // places memo), and a later tap on the pin reopens the sheet on
  // that crop's highlighted price row. A bare market-row tap passes
  // no listing and keeps the old behaviour — fly to the market pin
  // and select it — clearing any older crop focus.
  const showBoardOnMap = (farmId: string, listingId?: string) => {
    if (search) onSearchTextChange("");
    // A bazaar-row tap always wins the camera: drop any locate-me
    // override, which mapView otherwise ranks above focusView —
    // after a locate tap the button would again have appeared
    // to do nothing, the camera staying on the device location.
    // The automatic opening framing yields the same way.
    setUserView(null);
    setAutoView(null);
    setLocError(null);
    // The market's own coordinates, from the pin set when it is
    // already there, else from the unfiltered farm list (a
    // search may be filtering it off the map right now). A market
    // with no real coordinates gets no camera move — never a
    // fallback point.
    const target =
      farms.find((f) => f.id === farmId) ??
      (boardQuery.data?.farms ?? []).find((f) => f.id === farmId);
    const coords = target ? farmCoords(target) : null;
    if (coords) setFocusView(coords);
    setMapCropFocus(listingId ? { farmId, listingId } : null);
    setBoardFocusId(farmId);
    setSheetLevel("closed");
  };
  useEffect(() => {
    if (boardFocusId === null) return;
    if (!farms.some((f) => f.id === boardFocusId)) return;
    handleCardSelect(boardFocusId);
    setBoardFocusId(null);
    // handleCardSelect is stable enough for this one-shot handoff.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardFocusId, farms]);

  const toggleNearMe = () => {
    if (nearMe) {
      setNearMe(false);
      return;
    }
    if (buyerPos) {
      setNearMe(true);
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocMsg(L("ఈ ఫోన్ స్థానం ఇవ్వలేదు.", "This phone didn't share a location."));
      return;
    }
    setLocMsg(L("మీ స్థానం కనుగొంటోంది…", "Finding your location…"));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuyerPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearMe(true);
        setLocMsg(null);
      },
      () =>
        setLocMsg(
          L(
            "స్థానం దొరకలేదు — తాజావి ముందు చూపిస్తున్నాం.",
            "Couldn't find your location — showing freshest first.",
          ),
        ),
      { timeout: 12000 },
    );
  };

  /**
   * "Locate me": the ONLY way the map centres on the device location,
   * and only when the user asks. Tapping again (while located) returns
   * to the farm framing. Every tap gives visible feedback — a spinner
   * + "Finding your location…" while the browser works, the blue dot
   * on success, and a specific, tappable-to-retry reason on failure.
   * Browsers only allow geolocation on secure (https) contexts: on the
   * http pilot site the request is blocked before any permission
   * prompt, so that case gets its own honest message instead of the
   * old silent nothing.
   */
  const locateMe = () => {
    if (locBusy) return;
    if (userView) {
      setUserView(null);
      // A second tap returns to the farm framing — the automatic
      // opening framing goes too, or it would reassert itself.
      setAutoView(null);
      setLocError(null);
      return;
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setLocError("insecure");
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocError("unsupported");
      return;
    }
    setLocBusy(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setBuyerPos(here);
        setUserView(here);
        // A manual tap centres exactly on the device at street level,
        // replacing the automatic bbox framing.
        setAutoView(null);
        setLocBusy(false);
      },
      (err) => {
        setLocBusy(false);
        if (
          typeof window !== "undefined" &&
          window.isSecureContext === false
        ) {
          setLocError("insecure");
        } else if (err.code === err.PERMISSION_DENIED) {
          setLocError("denied");
        } else if (err.code === err.TIMEOUT) {
          setLocError("timeout");
        } else {
          setLocError("unavailable");
        }
      },
      { timeout: 12000, maximumAge: 60000 },
    );
  };

  /** The locate failure's words, in the current language. */
  const locErrorText = (reason: NonNullable<typeof locError>): string => {
    switch (reason) {
      case "insecure":
        return L(
          "స్థానం కోసం https కావాలి — ఈ సైట్ సర్టిఫికెట్ సిద్ధమైన తర్వాత https చిరునామాలో తెరిస్తే పనిచేస్తుంది.",
          "Location needs a secure https connection — it will work once this site's certificate is ready and you open the https address.",
        );
      case "denied":
        return L(
          "స్థాన అనుమతి ఆఫ్‌లో ఉంది — మీ బ్రౌజర్ సెట్టింగ్‌లలో ఈ సైట్‌కు స్థానం అనుమతించి, మళ్ళీ ప్రయత్నించండి.",
          "Location permission is off — allow location for this site in your browser settings, then try again.",
        );
      case "timeout":
        return L(
          "స్థానం కనుగొనడానికి చాలా సమయం పట్టింది — మళ్ళీ ప్రయత్నించడానికి నొక్కండి.",
          "Finding your location took too long — tap to try again.",
        );
      case "unsupported":
        return L(
          "ఈ బ్రౌజర్ స్థానం ఇవ్వలేదు.",
          "This browser can't share a location.",
        );
      default:
        return L(
          "మీ స్థానం ఇప్పుడు అందుబాటులో లేదు — మళ్ళీ ప్రయత్నించడానికి నొక్కండి.",
          "Your location isn't available right now — tap to try again.",
        );
    }
  };

  // Bottom-sheet drag, two stages: a flick up opens the sheet, a flick
  // down closes it, and a plain tap on the handle/header toggles
  // open ↔ closed. The ✕ button inside the header (marked data-sheet-btn)
  // keeps its own behaviour (it closes the sheet).
  const sheetDrag = useRef<{ startY: number; moved: boolean } | null>(null);
  const onSheetPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    sheetDrag.current = { startY: e.clientY, moved: false };
  };
  const onSheetPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = sheetDrag.current;
    if (d && Math.abs(e.clientY - d.startY) > 10) d.moved = true;
  };
  const onSheetPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = sheetDrag.current;
    sheetDrag.current = null;
    if (!d) return;
    if ((e.target as HTMLElement).closest("[data-sheet-btn]")) return;
    const dy = e.clientY - d.startY;
    if (!d.moved) {
      // A tap on the header toggles the sheet — closing it also
      // clears the pin/row selection (the highlight must not linger
      // on a list the buyer just put away).
      if (sheetLevel === "open") setSelectedFarmId(null);
      setSheetLevel((prev) => (prev === "open" ? "closed" : "open"));
    } else if (dy < -30) {
      setSheetLevel("open");
    } else if (dy > 30) {
      setSelectedFarmId(null);
      setSheetLevel("closed");
    }
  };

  // Voice search for the mic in the search bar (Web Speech API where the
  // phone offers it; a spoken-language match for the current toggle).
  const voiceSearch = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results?: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results?: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) {
      setLocMsg(
        L(
          "ఈ ఫోన్‌లో వాయిస్ శోధన లేదు — టైప్ చేసి వెతకండి.",
          "Voice search isn't available on this phone — type to search.",
        ),
      );
      setSheetExpanded(true);
      return;
    }
    try {
      const rec = new SR();
      rec.lang = lang === "en" ? "en-IN" : "te-IN";
      rec.interimResults = false;
      rec.onresult = (e) => {
        const text = e.results?.[0]?.[0]?.transcript;
        if (text) onSearchTextChange(text);
      };
      rec.onerror = () =>
        setLocMsg(
          L("వినబడలేదు — మళ్ళీ ప్రయత్నించండి.", "Didn't catch that — try again."),
        );
      rec.start();
    } catch {
      setLocMsg(
        L("వాయిస్ శోధన మొదలవలేదు.", "Voice search couldn't start."),
      );
    }
  };

  // Google-Maps-style search field, in light colours: a white rounded
  // bar with ONLY a colourful pin icon, the search field and a mic — no
  // photo, avatar or thumbnail inside the bar. It stands alone at full
  // width: the EN/TE toggle lives in the brand row above it on the map
  // stage (and beside it only in the no-map fallback layout below), so
  // the field is never squeezed and the toggle never sits where the
  // map's zoom controls render.
  const searchField = (
      <div className="flex w-full items-center gap-2 rounded-full bg-white py-2 pl-4 pr-2 shadow-[0_14px_36px_rgb(0_0_0/0.25)] ring-1 ring-black/10">
        <span aria-hidden className="shrink-0">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z"
              fill="#ea4335"
            />
            <path d="M12 2a7 7 0 0 0-7 7c0 1 .2 2 .6 3H12V2Z" fill="#fbbc04" opacity="0.85" />
            <path d="M12 2v10h6.4c.4-1 .6-2 .6-3a7 7 0 0 0-7-7Z" fill="#4285f4" opacity="0.9" />
            <path d="M5.6 12C7.2 16.6 12 22 12 22V12H5.6Z" fill="#34a853" opacity="0.9" />
            <circle cx="12" cy="9" r="2.6" fill="#fff" />
          </svg>
        </span>
        <label htmlFor="produce-search" className="sr-only">
          {L("పంట వెతకండి", "Search for a crop")}
        </label>
        <input
          {...FIELDS.listListings.search}
          id="produce-search"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          placeholder={L("ఇక్కడ వెతకండి…", "Search here…")}
          value={searchText}
          onChange={(e) => onSearchTextChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-[#23201a] outline-none placeholder:font-medium placeholder:text-[#7a6f5d]"
        />
        {searchText && (
          <button
            type="button"
            aria-label={L("శోధన తుడిచేయండి", "Clear search")}
            onClick={() => onSearchTextChange("")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1ead8] text-sm font-bold text-[#23201a]"
          >
            ✕
          </button>
        )}
        <button
          type="button"
          onClick={voiceSearch}
          aria-label={L("వాయిస్‌తో వెతకండి", "Search by voice")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#14532d] transition-colors hover:bg-[#eef6ee]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="2.5" width="6" height="11" rx="3" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
          </svg>
        </button>
      </div>
  );

  // Fallback (no-map list) layout only: the search field with the EN/TE
  // toggle beside it. The map stage does NOT use this — there the toggle
  // sits in the brand row, clear of the map's zoom controls.
  const searchBar = (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{searchField}</div>
      <LangToggle className="shrink-0 shadow-[0_14px_36px_rgb(0_0_0/0.25)]" />
    </div>
  );

  const chipsRow = (
    <PillsRow searchText={searchText} onSearchTextChange={onSearchTextChange} />
  );

  const cardFor = (listing: Listing, className?: string) => (
    <ListingCard
      key={listing.id}
      listing={listing}
      today={today}
      selected={selectedFarmId === listing.farm.id}
      distanceKm={distanceFrom(buyerPos, listing.farm)}
      onSelectFarm={handleCardSelect}
      onOpenFarm={goFarm}
      className={className}
      marketItemCount={
        isMarketFarm(listing.farm)
          ? listings.filter((l) => l.farm.id === listing.farm.id).length
          : undefined
      }
      correction={correctionSummary.get(listing.id)}
      onCorrectionSubmitted={() => setCorrectionRefresh((v) => v + 1)}
    />
  );

  /**
   * Places with no listings in the current view. Each one still gets
   * its OWN card in the sheet/list (see PlaceCard) so its pin tap has
   * somewhere true to land — this is what stops every pin from
   * appearing to open the one place that has listings (MVP).
   */
  const bareFarms = useMemo(() => {
    const withListings = new Set(listings.map((l) => l.farm.id));
    return farms.filter((f) => !withListings.has(f.id));
  }, [farms, listings]);

  const placeCardFor = (farm: Farm, className?: string) => (
    <PlaceCard
      key={farm.id}
      farm={farm}
      selected={selectedFarmId === farm.id}
      distanceKm={distanceFrom(buyerPos, farm)}
      onSelectFarm={handleCardSelect}
      onOpenFarm={goFarm}
      className={className}
    />
  );

  /**
   * The sheet's sections (user-approved split, price board now
   * MERGED into the bazaars): INDIVIDUAL FARMERS on top, with the
   * full listing cards they have today; then TWO city bazaar
   * sections — RYTHU BAZAARS — VISAKHAPATNAM and RYTHU BAZAARS —
   * HYDERABAD — on the same scroll, nearest city first (see
   * nearestCity), no switch, nothing hidden. Each bazaar row is
   * its OWN collapsible (accordion: one market open at a time,
   * choice remembered for the session via expandedBazaarMemory):
   * expanded, it shows that market's actual prices inline — first
   * 4, "See all prices (N) →" for the rest — with the market's
   * own price date and a "See on map" button; a market with no
   * prices expands to the "be the first to post" strip plus
   * Call/WhatsApp. A row's badge, date and prices all come from
   * the same unfiltered bazaar listings data, so a market can
   * never wear another market's prices or date.
   */
  const individualFarms = farms.filter((f) => !isMarketFarm(f));
  const marketFarms = farms.filter(isMarketFarm);
  /**
   * Sheet order when the viewer is located (nearMe + buyerPos —
   * switched on by the automatic opening request or the "Near me"
   * toggle): nearest place first, so the closest market's prices sit
   * at the top of the sheet instead of the busiest market's. A
   * place with no real location has no distance and sorts last.
   * With no location, pin order stands.
   */
  const nearestFirst = (list: Farm[]): Farm[] => {
    if (!nearMe || !buyerPos) return list;
    const dist = (f: Farm) =>
      distanceFrom(buyerPos, f) ?? Number.POSITIVE_INFINITY;
    return [...list].sort((a, b) => dist(a) - dist(b));
  };
  const orderedIndividualFarms = nearestFirst(individualFarms);
  const boardByFarm = new Map(boardMarkets.map((m) => [m.farm.id, m]));
  /**
   * The two city sides of the bazaar list (2026-12-09): Vizag/AP
   * markets and Hyderabad's four markets render as TWO sections on
   * the same scroll — no city switch, no hiding — ordered by the
   * viewer's location (nearestCity): near Hyderabad, the Hyderabad
   * section comes first; everywhere else (including denied / far
   * away), Vizag first. Within each section the rows stay
   * nearest-first when the viewer is located.
   */
  const vizagMarkets = marketFarms.filter((f) => farmCity(f) === "vizag");
  const hydMarkets = marketFarms.filter((f) => farmCity(f) === "hyderabad");
  const orderedVizagMarkets = nearestFirst(vizagMarkets);
  const orderedHydMarkets = nearestFirst(hydMarkets);

  const farmersSection = individualFarms.length > 0 && (
    <section aria-label={L("వ్యక్తిగత రైతులు", "Individual farmers")}>
      <h3 className="font-display px-1 pt-3 text-[16px] font-extrabold leading-tight text-[var(--text)]">
        👨‍🌾 {L("వ్యక్తిగత రైతులు", "Individual farmers")}
        <span className="ml-2 text-sm font-semibold text-[var(--dim)]">
          {individualFarms.length}
        </span>
      </h3>
      <div
        ref={listRef}
        className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[7vw] pb-1 pt-2.5 sm:px-[10vw]"
        aria-label={L("రైతుల జాబితా", "Farmer list")}
      >
        {/* One card group per farmer, nearest first when the viewer
            is located (orderedIndividualFarms), else in pin order: a
            farmer with listings shows their listing cards; one
            without shows their own PlaceCard. */}
        {orderedIndividualFarms.map((f) => {
          const fl = sortedListings.filter((l) => l.farm.id === f.id);
          if (fl.length === 0)
            return placeCardFor(
              f,
              "w-[84vw] max-w-[350px] shrink-0 snap-center",
            );
          return fl.map((listing) =>
            cardFor(listing, "w-[84vw] max-w-[350px] shrink-0 snap-center"),
          );
        })}
        <div aria-hidden className="w-14 shrink-0" />
      </div>
    </section>
  );

  /**
   * One city's bazaar section — same rows, same accordion, only the
   * heading and the price-type note differ. The Vizag side lists
   * RETAIL prices (refreshed daily from @vizag_vegetables); the
   * Hyderabad side lists Agmarknet MODAL prices dated 9 Dec 2026,
   * and the section says so in plain words — including that they
   * are NOT today's prices — because the daily cron still covers
   * Vizag only and Hyderabad goes stale until a refresh source is
   * added. Each row still carries its own price date too.
   */
  const bazaarSection = (city: CitySide, list: Farm[]) => {
    if (list.length === 0) return null;
    const withPrices = list.filter((f) => boardByFarm.has(f.id)).length;
    const withoutPrices = list.length - withPrices;
    const isHyd = city === "hyderabad";
    return (
    <section
      aria-label={
        isHyd
          ? L("రైతు బజార్లు — హైదరాబాద్", "Rythu Bazaars — Hyderabad")
          : L("రైతు బజార్లు — విశాఖపట్నం", "Rythu Bazaars — Visakhapatnam")
      }
      className="mt-3 rounded-3xl bg-[var(--surface)] p-3.5 shadow-sm ring-1 ring-black/5"
    >
      {/* Plain section title — NOT a collapsible any more. The
          per-market rows below are the collapsibles; the header just
          names the section, counts the markets and tells the buyer
          how to see a market's prices. */}
      <h3 className="font-display text-[16px] font-extrabold leading-tight text-[var(--text)]">
        🏪{" "}
        {isHyd
          ? L("రైతు బజార్లు — హైదరాబాద్", "Rythu Bazaars — Hyderabad")
          : L("రైతు బజార్లు — విశాఖపట్నం", "Rythu Bazaars — Visakhapatnam")}
        <span className="ml-1.5 text-sm font-semibold text-[var(--dim)]">
          · {list.length}
        </span>
      </h3>
      <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
        {L(
          `ధరలు చూడటానికి మార్కెట్‌ను నొక్కండి · ${withPrices} చోట్ల ధరలు ఉన్నాయి · ${withoutPrices} చోట్ల ధరలు ఇంకా లేవు${nearMe && buyerPos ? " · దగ్గరవి ముందు" : ""}`,
          `Tap a market to see its prices · ${withPrices} with prices · ${withoutPrices} without prices yet${nearMe && buyerPos ? " · nearest first" : ""}`,
        )}
      </p>
      {/* Hyderabad: say plainly what these prices are and how old
          they are — Agmarknet modal prices from 9 Dec 2026, NOT
          today's prices — so nobody mistakes a stale modal list
          for a fresh retail board. */}
      {isHyd && (
        <p className="mt-1.5 rounded-xl bg-[#fff7e0] px-3 py-2 text-xs font-bold leading-snug text-[#6b4e00] ring-1 ring-[#b7791f]/40">
          {L(
            "⚠️ ఆగ్మార్క్‌నెట్ మోడల్ ధరలు · 9 డిసెంబర్ 2026 తేదీవి — ఇవి ఈరోజు ధరలు కావు",
            "⚠️ Agmarknet modal prices · dated 9 Dec 2026 — these are not today's prices",
          )}
        </p>
      )}
      <div ref={bazaarRef} className="mt-1.5">
        {list.map((f) => {
          const entry = boardByFarm.get(f.id);
          const rowDate = entry ? boardDateFor(entry) : null;
          // Distance from the viewer, when the viewer is located —
          // shown beside the village so the nearest market reads as
          // the nearest at a glance.
          const rowDist = buyerPos ? distanceFrom(buyerPos, f) : null;
          const expanded = expandedBazaarId === f.id;
          const showAll = bazaarShowAll.has(f.id);
          const visibleItems = entry
            ? showAll
              ? entry.items
              : entry.items.slice(0, 4)
            : [];
          // Google Maps directions to this market's own stored
          // coordinates — null when it has none, so no button.
          const dir = directionsUrl(f);
          return (
            <div
              key={f.id}
              data-farm-card={f.id}
              className={`border-t border-[var(--border)] first:border-t-0 ${
                selectedFarmId === f.id ? "map-selected rounded-xl" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  // Tapping the market row selects it too: its pin
                  // pulses on the map and the row highlights — the
                  // two-way half of the pin ↔ list selection.
                  handleCardSelect(f.id);
                  setExpandedBazaar(expanded ? null : f.id);
                }}
                aria-expanded={expanded}
                aria-label={L(
                  `${f.farmerName} — ${expanded ? "ధరలు మూసివేయండి" : "ధరలు చూడండి"}`,
                  `${f.farmerName} — ${expanded ? "hide prices" : "see prices"}`,
                )}
                className="flex w-full items-center gap-2.5 py-2.5 text-left"
              >
                <span
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg"
                >
                  🏪
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-snug text-[var(--text)]">
                    {f.farmerName}
                  </span>
                  <span className="block truncate text-xs leading-snug text-[var(--dim)]">
                    {rowDist !== null
                      ? `${formatDistance(rowDist, lang)} · ${locationLine(f, lang)}`
                      : locationLine(f, lang)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {entry ? (
                    <PricesAvailableBadge count={entry.items.length} />
                  ) : (
                    <NoPricesBadge />
                  )}
                  {entry && rowDate && (
                    <span className="text-[11px] font-semibold text-[var(--dim)]">
                      {lang === "en"
                        ? `Prices dated ${rowDate}`
                        : `ధరల తేదీ: ${rowDate}`}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden
                  className="shrink-0 text-base font-bold text-[var(--dim)]"
                >
                  {expanded ? "⌄" : "›"}
                </span>
              </button>
              {expanded && entry && (
                <div className="pb-2.5">
                  <div>
                    {visibleItems.map((l) => (
                      <div key={l.id}>
                      <button
                        type="button"
                        data-listing-row={l.id}
                        onClick={() => showBoardOnMap(f.id, l.id)}
                        aria-label={L(
                          `${productName(l, lang)} — మ్యాప్‌లో ${f.farmerName} చూడండి`,
                          `${productName(l, lang)} — see ${f.farmerName} on the map`,
                        )}
                        className={`flex w-full items-center gap-2.5 border-t border-[var(--border)] py-2 text-left first:border-t-0 ${
                          mapCropFocus?.farmId === f.id &&
                          mapCropFocus?.listingId === l.id
                            ? "map-selected rounded-xl"
                            : ""
                        }`}
                      >
                        <span
                          aria-hidden
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg"
                        >
                          {productEmoji(l.productEn)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold leading-snug text-[var(--text)]">
                            {productName(l, lang)}
                          </span>
                          <span className="block truncate text-xs leading-snug text-[var(--dim)]">
                            {lang === "en"
                              ? (l.productTe ?? l.productEn)
                              : l.productEn}
                          </span>
                        </span>
                        {l.soldOut ? (
                          <span className="shrink-0 rounded-full bg-[#e05224]/10 px-2 py-1 text-xs font-extrabold text-[var(--terra)]">
                            {L("అయిపోయింది", "Sold out")}
                          </span>
                        ) : (
                          <span className="font-display shrink-0 text-[15px] font-extrabold text-[#14532d]">
                            ₹{l.priceInr.toLocaleString("en-IN")}
                            <span className="text-xs font-bold text-[var(--dim)]">
                              /{unitPer(l.unit as Unit, lang)}
                            </span>
                          </span>
                        )}
                      </button>
                      {/* Crowd correction for this price row: the
                          freshness badge, the ready-for-review flag
                          when 3 buyers agree, and the "Wrong price?"
                          link. The row button above only flies the
                          map — this link opens the correction sheet
                          instead, and never changes the price. */}
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)]/60 py-1.5">
                        <CheckedBadge listing={l} today={today} />
                        <CorrectionReadyNote entry={correctionSummary.get(l.id)} />
                        <WrongPriceButton
                          listing={l}
                          correction={correctionSummary.get(l.id)}
                          onSubmitted={() => setCorrectionRefresh((v) => v + 1)}
                        />
                      </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 pt-1">
                    {entry.items.length > 4 ? (
                      <button
                        type="button"
                        onClick={() => toggleBazaarShowAll(f.id)}
                        aria-expanded={showAll}
                        className="rounded-full px-2 py-1 text-sm font-extrabold text-[#14532d]"
                      >
                        {showAll
                          ? L("తక్కువ చూపించండి ⌃", "Show less ⌃")
                          : L(
                              `అన్ని ధరలు చూడండి (${entry.items.length}) →`,
                              `See all prices (${entry.items.length}) →`,
                            )}
                      </button>
                    ) : (
                      <span />
                    )}
                    {dir && (
                      <a
                        href={dir}
                        target="_blank"
                        rel="noopener"
                        aria-label={L(
                          `${f.farmerName} కు దారి`,
                          `Directions to ${f.farmerName}`,
                        )}
                        className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-extrabold text-[#14532d] shadow-md ring-1 ring-black/10"
                      >
                        {L("🧭 దారి", "🧭 Directions")}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => showBoardOnMap(f.id)}
                      className="shrink-0 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-white shadow-md"
                    >
                      {L("🗺️ మ్యాప్‌లో చూడండి", "🗺️ See on map")}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => goFarm(f.id)}
                    aria-label={L(
                      `${f.farmerName} పేజీ చూడండి`,
                      `See ${f.farmerName}'s page`,
                    )}
                    className="mt-1 w-full text-right text-sm font-bold text-[var(--accent)]"
                  >
                    {L("ఈ మార్కెట్ చూడండి →", "See this market →")}
                  </button>
                </div>
              )}
              {expanded && !entry && (
                <div className="pb-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 ring-1 ring-black/5">
                    <p className="min-w-0 text-[13px] font-bold text-[var(--text)]">
                      {L(
                        "ధరలు ఇంకా లేవు — ఇక్కడ ధర పెట్టిన మొదటి వారు మీరే అవ్వండి",
                        "No prices yet — be the first to post a price here",
                      )}
                    </p>
                    <a
                      href={whatsappPostUrl(lang)}
                      target="_blank"
                      rel="noopener"
                      aria-label={L(
                        `${f.farmerName} కోసం WhatsApp లో ధర పెట్టండి`,
                        `Post a price for ${f.farmerName} on WhatsApp`,
                      )}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
                    >
                      <WhatsAppGlyph size={15} color="#25d366" />
                      {L("WhatsApp లో పెట్టండి", "Post on WhatsApp")}
                    </a>
                  </div>
                  {f.hidePhone && <NumberHiddenNote className="mt-2" />}
                  <div className="mt-2 flex items-center gap-2">
                    {f.hidePhone ? (
                      <WhatsAppMainButton farm={f} />
                    ) : hasPhone(f) ? (
                      <>
                        <a
                          href={`tel:+91${f.phone}`}
                          aria-label={L(
                            `${f.farmerName} కు కాల్ చేయండి`,
                            `Call ${f.farmerName}`,
                          )}
                          className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-3 text-center text-base font-extrabold text-white shadow-md"
                        >
                          {L("📞 కాల్ చేయి", "📞 Call")}
                        </a>
                        <a
                          href={whatsappUrl(f.phone, lang)}
                          target="_blank"
                          rel="noopener"
                          aria-label={L(
                            `${f.farmerName} కు WhatsApp చేయండి`,
                            `WhatsApp ${f.farmerName}`,
                          )}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] shadow-md"
                        >
                          <WhatsAppGlyph size={20} color="#ffffff" />
                        </a>
                      </>
                    ) : null}
                    {dir && (
                      <a
                        href={dir}
                        target="_blank"
                        rel="noopener"
                        aria-label={L(
                          `${f.farmerName} కు దారి`,
                          `Directions to ${f.farmerName}`,
                        )}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg shadow-md"
                      >
                        🧭
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => goFarm(f.id)}
                    aria-label={L(
                      `${f.farmerName} పేజీ చూడండి`,
                      `See ${f.farmerName}'s page`,
                    )}
                    className="mt-1.5 w-full text-right text-sm font-bold text-[var(--accent)]"
                  >
                    {L("ఈ మార్కెట్ చూడండి →", "See this market →")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
    );
  };

  const vizagBazaarsSection = bazaarSection("vizag", orderedVizagMarkets);
  const hydBazaarsSection = bazaarSection("hyderabad", orderedHydMarkets);

  /**
   * The comparison view (see the `comparison` memo): rendered INSTEAD
   * of the farmers + bazaars sections while a crop is selected. ONE
   * white card per product+unit: a header naming the crop in both
   * languages, its unit, and how many places sell it — then ONE flat
   * list of every place selling it, BOTH cities together (Vizag
   * retail and Hyderabad Agmarknet modal in the same list, per the
   * user's direct ask, 2026-12-09). Each row carries its OWN city,
   * price type and price date (a market's recorded list date — MVP
   * 9 Dec 2026, Patamata 24 Nov 2026, Hyderabad 9 Dec 2026 — or the
   * day the listing was posted; never another place's date, never
   * "today" for a stale list), and Call + See on map on every row
   * (Call dials that place's own phone; See on map reuses
   * showBoardOnMap — closes the sheet, flies to that pin).
   * NO RANKING in the merged list: no "★ Cheapest" badge, no price
   * gap — the list mixes retail and modal prices from different
   * dates, so ranking them would mislead (see the comparison memo).
   * Instead a sort control above the rows lets the buyer choose
   * "Nearest" (default) or "Lowest price" (cheapest first — honest
   * only because every row is labelled with its price type and
   * date), remembered for the session (compareSortMemory). The amber
   * note under the header says the same in plain words.
   * The wrapper carries bazaarRef so a pin tap can still scroll to
   * the selected place's row (the selection-scroll poll looks there
   * when the bazaar rows are not rendered).
   */
  const comparisonSection = comparison && (
    <div ref={bazaarRef} className="mt-2 flex flex-col gap-3">
      {comparison.map((g) => (
        <section
          key={`${g.rep.productEn}|${g.unit}`}
          aria-label={L(
            `${productName(g.rep, "te")} ధరల పోలిక`,
            `${g.rep.productEn} price comparison`,
          )}
          className="rounded-3xl bg-[var(--surface)] p-3.5 shadow-sm ring-1 ring-black/5"
        >
          <h3 className="font-display text-[16px] font-extrabold leading-tight text-[var(--text)]">
            <span aria-hidden>{productEmoji(g.rep.productEn)}</span>{" "}
            {productName(g.rep, lang)}
            <span className="ml-1.5 text-sm font-semibold text-[var(--dim)]">
              {lang === "en" ? (g.rep.productTe ?? "") : g.rep.productEn}
            </span>
          </h3>
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            {unitLabel(g.unit, lang)}
            {" · "}
            {L(
              `${g.rows.length} చోట్లు అమ్ముతున్నాయి`,
              `${g.rows.length} ${g.rows.length === 1 ? "place" : "places"} selling`,
            )}
          </p>
          {/* Sort control for the merged list — two tappable pills,
              choice remembered for the session (compareSort). The
              list mixes retail and modal prices from different
              dates, so "Lowest price" is honest only because every
              row below is labelled with its price type and date. */}
          <div
            role="group"
            aria-label={L("జాబితా క్రమం", "Sort the list")}
            className="mt-2 flex gap-2"
          >
            <button
              type="button"
              onClick={() => setCompareSort("nearest")}
              aria-pressed={compareSort === "nearest"}
              className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-extrabold shadow-sm ring-1 ring-black/10 ${
                compareSort === "nearest"
                  ? "bg-[var(--accent)] text-white"
                  : "bg-white text-[#14532d]"
              }`}
            >
              {L("📍 దగ్గరవి", "📍 Nearest")}
            </button>
            <button
              type="button"
              onClick={() => setCompareSort("price")}
              aria-pressed={compareSort === "price"}
              className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-extrabold shadow-sm ring-1 ring-black/10 ${
                compareSort === "price"
                  ? "bg-[var(--accent)] text-white"
                  : "bg-white text-[#14532d]"
              }`}
            >
              {L("💰 తక్కువ ధర", "💰 Lowest price")}
            </button>
          </div>
          {/* The merged list mixes retail and modal prices from
              different dates and places — say so plainly, and point
              at the per-row labels that keep it honest. */}
          <p className="mt-2 rounded-xl bg-[#fff7e0] px-3 py-2 text-xs font-bold leading-snug text-[#6b4e00] ring-1 ring-[#b7791f]/40">
            {L(
              "⚠️ వేర్వేరు చోట్ల, వేర్వేరు తేదీలు, వేర్వేరు ధర రకాలు — ప్రతి వరుసలో దాని నగరం, ధర రకం, తేదీ చూడండి",
              "⚠️ Different places, dates and price types — each row shows its own city, price type and date",
            )}
          </p>
          <div className="mt-1.5">
            {g.rows.map((l) => {
              const f = l.farm;
              const market = isMarketFarm(f);
              const listDate = market ? marketPriceDate(f, lang) : null;
              // Per-row labels that keep the merged list honest: the
              // place's own city (Hyderabad for the Hyderabad side,
              // the market's own district — Visakhapatnam, Vijayawada
              // … — for the Vizag/AP side) and its price type
              // (Agmarknet modal for Hyderabad markets, Retail
              // everywhere else). The date rides on the line below.
              const rowCity =
                farmCity(f) === "hyderabad"
                  ? L("హైదరాబాద్", "Hyderabad")
                  : (f.district ?? L("ఆంధ్రప్రదేశ్", "Andhra Pradesh"));
              const priceType =
                marketPriceSource(f, lang) ?? L("రిటైల్", "Retail");
              // Google Maps directions to this place's own stored
              // coordinates — null when it has none, so no button.
              const dir = directionsUrl(f);
              return (
                <div
                  key={l.id}
                  data-farm-card={f.id}
                  className={`border-t border-[var(--border)] first:border-t-0 ${
                    selectedFarmId === f.id
                      ? "map-selected rounded-xl"
                      : ""
                  }`}
                >
                  {/* Tapping the row itself selects this place: its
                      pin pulses on the map (via handleCardSelect) and
                      the row highlights — the two-way half of the
                      pin ↔ list selection. The action buttons below
                      keep their own taps. */}
                  <div
                    onClick={() => handleCardSelect(f.id)}
                    className="flex cursor-pointer items-start gap-2.5 pb-1 pt-2.5"
                  >
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg"
                    >
                      {market ? "🏪" : "👨‍🌾"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold leading-snug text-[var(--text)]">
                        {f.farmerName}
                      </span>
                      <span className="block truncate text-xs leading-snug text-[var(--dim)]">
                        {locationLine(f, lang)}
                      </span>
                      <span className="block text-[11px] font-semibold leading-snug text-[var(--dim)]">
                        {rowCity} · {priceType}
                      </span>
                      <span className="block text-[11px] font-semibold leading-snug text-[var(--dim)]">
                        {listDate
                          ? lang === "en"
                            ? `Prices dated ${listDate}`
                            : `ధరల తేదీ: ${listDate}`
                          : lang === "en"
                            ? `Posted ${dayLabel(l.createdAt)}`
                            : `పెట్టిన తేదీ: ${dayLabel(l.createdAt)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-display text-xl font-extrabold leading-none text-[#14532d]">
                        ₹{l.priceInr.toLocaleString("en-IN")}
                        <span className="text-xs font-bold text-[var(--dim)]">
                          /{unitPer(g.unit, lang)}
                        </span>
                      </span>
                    </span>
                  </div>
                  {f.hidePhone && <NumberHiddenNote className="pb-1.5" />}
                  {/* Actions on a compared price — two rows so nothing
                      is ever clipped on a narrow phone: Call + See on
                      map first, then the crowd-correction items
                      (freshness badge, ready flag, "Wrong price?")
                      right-aligned on their own line. */}
                  <div className="flex flex-wrap items-center gap-2 pb-2.5">
                    {f.hidePhone ? (
                      <WhatsAppMainButton farm={f} small />
                    ) : hasPhone(f) ? (
                      <a
                        href={`tel:+91${f.phone}`}
                        aria-label={L(
                          `${f.farmerName} కు కాల్ చేయండి`,
                          `Call ${f.farmerName}`,
                        )}
                        className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-2.5 text-center text-sm font-extrabold text-white shadow-md"
                      >
                        {L("📞 కాల్ చేయి", "📞 Call")}
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => showBoardOnMap(f.id, l.id)}
                      aria-label={L(
                        `మ్యాప్‌లో ${f.farmerName} చూడండి`,
                        `See ${f.farmerName} on the map`,
                      )}
                      className="shrink-0 rounded-full bg-white px-3.5 py-2.5 text-sm font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
                    >
                      {L("🗺️ మ్యాప్‌లో చూడండి", "🗺️ See on map")}
                    </button>
                    {dir && (
                      <a
                        href={dir}
                        target="_blank"
                        rel="noopener"
                        aria-label={L(
                          `${f.farmerName} కు దారి`,
                          `Directions to ${f.farmerName}`,
                        )}
                        className="shrink-0 rounded-full bg-white px-3.5 py-2.5 text-sm font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
                      >
                        {L("🧭 దారి", "🧭 Directions")}
                      </a>
                    )}
                    {/* Crowd correction for this compared price:
                        freshness, ready-for-review flag, "Wrong
                        price?" — never changes the price itself. */}
                    <span className="flex w-full flex-wrap items-center justify-end gap-x-2 gap-y-1">
                      <CheckedBadge listing={l} today={today} />
                      <CorrectionReadyNote entry={correctionSummary.get(l.id)} />
                      <WrongPriceButton
                        listing={l}
                        correction={correctionSummary.get(l.id)}
                        onSubmitted={() => setCorrectionRefresh((v) => v + 1)}
                      />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );

  /**
   * The locate-me and sell buttons — ONE control each, rendered in
   * exactly one anchored spot at a time: riding the open sheet's top
   * edge while the sheet is open, and in a viewport-fixed dock at the
   * bottom-right (just above the closed sheet tab) while it is closed.
   * They are UI chrome, never map content: fixed anchoring means a
   * map pan/zoom or a page scroll can never carry them over the pins.
   */
  const locateButton = (
    <button
      type="button"
      onClick={locateMe}
      aria-pressed={userView !== null}
      aria-busy={locBusy}
      aria-label={
        locBusy
          ? L("మీ స్థానం కనుగొంటోంది…", "Finding your location…")
          : userView
            ? L("పొలాల దగ్గరకు తిరిగి వెళ్ళండి", "Back to the farms")
            : L("నా స్థానం చూపించండి", "Show my location")
      }
      className={`pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl shadow-[0_12px_28px_rgb(0_0_0/0.35)] ring-1 ring-black/10 ${
        userView
          ? "bg-[var(--accent)] text-white"
          : "bg-white text-[#14532d]"
      }`}
    >
      {locBusy ? (
        <span
          aria-hidden
          className="h-5 w-5 animate-spin rounded-full border-[3px] border-[#2563eb] border-t-transparent"
        />
      ) : (
        "🎯"
      )}
    </button>
  );
  const sellButton = (
    <button
      type="button"
      onClick={goSell}
      aria-label={L("మీ పంట అమ్మండి", "Sell your produce")}
      className="pointer-events-auto shrink-0 rounded-full bg-[var(--turmeric)] px-5 py-3 text-base font-extrabold text-[#3a2a05] shadow-[0_12px_28px_rgb(0_0_0/0.35)]"
    >
      {L("+ అమ్మండి", "+ Sell")}
    </button>
  );

  /* ---------- Immersive map stage (Snapchat-Map style) ---------- */
  if (stage) {
    return (
      <div className="pastel-map relative h-[100dvh] overflow-hidden">
        <div className="absolute inset-0">
          <FarmMap
            places={mapPlaces}
            selectSignal={selectSignal}
            onSelect={handleMapSelect}
            onUnavailableChange={setMapUnavailable}
            center={mapView.center}
            zoom={mapView.zoom}
            emptyText=""
          />
        </div>
        {/* First-load state floats ON the map as a small pill — the map
            shell above and below stays put, so there is no full-screen
            loading page and no swap when the pins arrive. With cached
            data these never appear at all (data is already present). */}
        {query.isPending && places.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[38%] z-10 flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-[var(--glass)] px-4 py-2 text-sm font-bold text-[var(--text)] shadow-[0_10px_28px_rgb(0_0_0/0.25)] ring-1 ring-black/5 backdrop-blur-md">
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent"
              />
              {L("పంటలు వస్తున్నాయి…", "Loading produce…")}
            </span>
          </div>
        )}
        {query.isError && !query.data && (
          <div className="absolute inset-x-0 top-[38%] z-10 flex justify-center px-4">
            <button
              type="button"
              onClick={() => query.refetch()}
              className="rounded-full bg-[var(--glass)] px-5 py-2.5 text-sm font-bold text-[var(--text)] shadow-[0_10px_28px_rgb(0_0_0/0.25)] ring-1 ring-black/5 backdrop-blur-md"
            >
              {L(
                "లోడ్ కాలేదు — మళ్ళీ ప్రయత్నించడానికి నొక్కండి",
                "Couldn't load — tap to retry",
              )}
            </button>
          </div>
        )}
        {/* Locate-me feedback floats ON the map, centred below the
            top stack AND below the map's zoom control (which now sits
            under the stack at the right edge), so it never covers
            either: a spinner pill while the browser looks for the
            device, and — on failure — the exact reason as a pill that
            retries the lookup when tapped. A failed tap is never
            silent. */}
        {/*
            While the AUTOMATIC opening request is in flight the pill
            explains why the app is asking at all — "closest markets
            first" — because the browser's own permission prompt gives
            no reason. A manual tap keeps the plain "Finding your
            location…" wording. */}
        {(locBusy || autoLocatePending) && (
          <div className="pointer-events-none absolute inset-x-0 top-[17.25rem] z-20 flex justify-center px-4">
            <span className="flex items-center gap-2 rounded-full bg-[var(--glass)] px-4 py-2 text-sm font-bold text-[var(--text)] shadow-[0_10px_28px_rgb(0_0_0/0.25)] ring-1 ring-black/5 backdrop-blur-md">
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#2563eb] border-t-transparent"
              />
              {autoLocatePending
                ? L(
                    "📍 మీ దగ్గరి ధరలు ముందు చూపించడానికి మీ స్థానం అడుగుతున్నాం…",
                    "📍 Sharing your location shows the closest markets and prices first…",
                  )
                : L("మీ స్థానం కనుగొంటోంది…", "Finding your location…")}
            </span>
          </div>
        )}
        {!locBusy && locError && (
          <div className="absolute inset-x-0 top-[17.25rem] z-20 flex justify-center px-4">
            <button
              type="button"
              onClick={locateMe}
              aria-label={`${locErrorText(locError)} ${L("మళ్ళీ ప్రయత్నించండి", "Try again")}`}
              className="flex max-w-md items-center gap-2.5 rounded-3xl bg-[var(--glass)] px-4 py-2.5 text-left text-[13px] font-semibold leading-snug text-[var(--text)] shadow-[0_10px_28px_rgb(0_0_0/0.25)] ring-1 ring-black/5 backdrop-blur-md"
            >
              <span aria-hidden className="shrink-0 text-base">📍</span>
              <span className="min-w-0">{locErrorText(locError)}</span>
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-base font-bold text-white"
              >
                ↻
              </span>
            </button>
          </div>
        )}
        {/* Top stack, one organised system in three rows, nothing
            overlapping anything:
            1. Brand row — the FarmNest wordmark pill (sprout mark +
               name, from the central config so a rename touches one
               place) on the left, the EN/TE toggle on the right.
            2. The white rounded search bar at FULL width — colourful
               pin and mic only, no photo inside — so it is never
               squeezed by the toggle.
            3. The tight white crop pills, scrolling under a soft fade
               at the right edge instead of a hard mid-word cut.
            The map's own zoom/compass control is pushed below this
            whole stack in theme.css (.maplibregl-ctrl-top-right), so
            the toggle can never cover it. The stack is viewport-FIXED
            so a page scroll or map pan can never carry it off the top
            of the screen. */}
        <div className="fixed inset-x-0 top-0 z-20 pt-[max(0.6rem,env(safe-area-inset-top))]">
          <div className="mx-auto w-full max-w-3xl px-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/95 py-1 pl-2 pr-3 shadow-[0_8px_22px_rgb(0_0_0/0.18)] ring-1 ring-black/5">
                <SproutMark small />
                <span className="font-display text-[15px] font-extrabold leading-none tracking-tight text-[#14532d]">
                  {APP_CONFIG.appName}
                </span>
              </span>
              <LangToggle className="shrink-0 shadow-[0_8px_22px_rgb(0_0_0/0.18)]" />
            </div>
            <div className="mt-2">{searchField}</div>
            {chipsRow}
          </div>
        </div>

        {/* Bottom sheet, two stages only. OPEN: the farm
            cards, capped well below full screen so it never takes over
            the map. CLOSED: the panel slides fully away and only a slim
            tab above the bottom nav remains ("Fresh farms • … ⌃") —
            tapping it opens the sheet. One way in, one way out: the tab
            opens it; the ✕ button, a header tap, or a drag down closes
            it. There is no middle peek stage and no collapse button. */}
        <div className="sheet-up fixed inset-x-0 bottom-0 z-20">
          {/* OPEN sheet: locate-me + sell ride just above the sheet's
              top edge, so they follow it as it opens and never sit on
              top of the pins in the middle of the map. The sheet itself
              is viewport-FIXED (not absolute in the stage), so it stays
              docked at the bottom of the screen whatever the map or
              the page does. When the sheet is CLOSED the two buttons
              render in their own fixed dock above the tab instead —
              see below the sheet. */}
          {sheetExpanded && (
            <div className="pointer-events-none absolute inset-x-0 bottom-full z-30 flex items-end justify-between px-3 pb-3">
              {locateButton}
              {sellButton}
            </div>
          )}
          <div
            className={`relative mx-auto w-full max-w-5xl rounded-t-[2rem] bg-[#faf6ea] px-3 pt-1.5 shadow-[0_-14px_44px_rgb(0_0_0/0.28)] transition-all duration-300 ${
              sheetLevel === "closed"
                ? "invisible translate-y-[110%]"
                : "visible translate-y-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
            }`}
          >
            <div
              onPointerDown={onSheetPointerDown}
              onPointerMove={onSheetPointerMove}
              onPointerUp={onSheetPointerUp}
              className="cursor-pointer touch-none select-none pb-0.5 pt-0.5"
            >
              <div
                aria-hidden
                className="mx-auto h-1.5 w-12 rounded-full bg-black/15"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
              <h2 className="font-display min-w-0 truncate text-[17px] font-extrabold text-[var(--text)]">
                {search
                  ? L(`${search} అమ్మే పొలాలు`, `Farms selling ${search}`)
                  : nearMe && buyerPos
                    ? L("దగ్గరలో ఉన్న పొలాలు", "Farms near you")
                    : farms.length > 0 &&
                        farms.every(isMarketFarm)
                      ? L("రైతు బజార్లు", "Rythu Bazaars")
                      : L("తాజా పొలాలు", "Fresh farms")}
                <span className="ml-2 whitespace-nowrap text-sm font-semibold text-[var(--dim)]">
                  {placesCountLabel(farms)}
                </span>
              </h2>
              {/* The ✕ exists only while the sheet is open — when the
                  sheet is closed the panel is slid away, so a close
                  button in it would be unreachable dead weight. */}
              {sheetExpanded && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-sheet-btn
                    onClick={() => {
                      setSelectedFarmId(null);
                      setSheetLevel("closed");
                    }}
                    aria-label={L("జాబితాను మూసివేయండి — పూర్తి మ్యాప్ చూడండి", "Close the list — see the full map")}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] text-sm font-bold text-[var(--dim)] shadow-md ring-1 ring-black/5"
                  >
                    ✕
                  </button>
                </div>
              )}
              </div>
            </div>
            {/* Cards live in the open sheet only: the area animates
                open and is capped so the sheet never covers the whole
                screen. */}
            <div
              className={`grid transition-all duration-300 ${
                sheetExpanded
                  ? "visible grid-rows-[1fr] opacity-100"
                  : "invisible grid-rows-[0fr] opacity-0"
              }`}
            >
              <div data-sheet-scroll className="max-h-[62dvh] min-h-0 overflow-y-auto overflow-x-hidden">
            {search && (
              <div className="mt-2 flex items-start justify-between gap-2 rounded-[1.25rem] bg-[var(--turmeric)]/25 px-3.5 py-2 ring-1 ring-[var(--turmeric)]/50">
                <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-[var(--text)]">
                  {L(
                    `🗺️ “${search}” ఉన్న పొలాలే మ్యాప్‌లో ఉన్నాయి`,
                    `🗺️ Only farms with “${search}” are on the map`,
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onSearchTextChange("")}
                  aria-label={L(
                    "శోధన తుడిచి అన్ని పొలాలు చూడండి",
                    "Clear the search and see all farms",
                  )}
                  className="mt-0.5 shrink-0 whitespace-nowrap rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--text)] shadow-sm ring-1 ring-black/5"
                >
                  {L("అన్నీ చూడండి ✕", "See all ✕")}
                </button>
              </div>
            )}
            {locMsg && (
              <p className="mt-1.5 w-fit rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm ring-1 ring-black/5">
                {locMsg}
              </p>
            )}
            {/* Sheet content. With NO crop selected: the sections —
                individual farmers' full cards first, then the two
                city bazaar sections (Visakhapatnam and Hyderabad,
                nearest city first), each row expanding in place
                to show that market's own prices (the old standalone
                price board is gone; its prices live in these rows
                now). While a crop IS selected (search or pill), the
                price COMPARISON replaces the sections: ONE flat card
                per product+unit with every place selling it, both
                cities together, sorted Nearest / Lowest price (see
                compareSort) — no Cheapest badge, no gap, each row
                labelled with its own city, price type and date.
                Clearing the search ("See all ✕" above) returns to
                the sections. Every pin still scrolls to a card/row
                that belongs to that exact place (the selection-scroll
                poll looks in both). */}
            {comparison ? (
              comparisonSection
            ) : (
              <>
                {farmersSection}
                {/* Two city sections on the same scroll, nearest
                    city first (nearestCity): near Hyderabad the
                    Hyderabad section comes first, everywhere else
                    Vizag first. No switch, nothing hidden. */}
                {nearestCity === "hyderabad" ? (
                  <>
                    {hydBazaarsSection}
                    {vizagBazaarsSection}
                  </>
                ) : (
                  <>
                    {vizagBazaarsSection}
                    {hydBazaarsSection}
                  </>
                )}
              </>
            )}
              </div>
            </div>
          </div>
        </div>

        {/* Closed stage dock: locate-me + sell, viewport-FIXED at the
            bottom-right, just above the sheet tab — one anchored spot
            they never leave, clear of the tab, the bottom nav, the
            zoom controls and (at the default framing) the pins. */}
        {sheetLevel === "closed" && (
          <div className="fixed bottom-[calc(10.15rem+env(safe-area-inset-bottom))] right-3 z-30 flex items-center gap-2.5">
            {locateButton}
            {sellButton}
          </div>
        )}

        {/* Closed stage: the sheet is gone and only this slim tab
            (~40px) sits above the bottom nav — tap it to open the
            sheet. It never covers more than a sliver of the map. The
            tab is viewport-FIXED, docked at the bottom of the screen:
            panning or zooming the map (or any page scroll) can never
            float it up into the middle of the map over the pins. */}
        {sheetLevel === "closed" && (
          <div className="fixed inset-x-0 bottom-[calc(6.9rem+env(safe-area-inset-bottom))] z-20 flex justify-center">
            <button
              type="button"
              onClick={() => setSheetLevel("open")}
              aria-label={L("జాబితా చూపించండి", "Show the list")}
              className="sheet-up flex items-center gap-2 rounded-full bg-[#faf6ea] py-2 pl-4 pr-3 text-sm font-extrabold text-[var(--text)] shadow-[0_12px_30px_rgb(0_0_0/0.35)] ring-1 ring-black/10"
            >
              <span aria-hidden className="h-1.5 w-8 rounded-full bg-black/20" />
              {search
                ? L(`${search} అమ్మే పొలాలు`, `Farms selling ${search}`)
                : farms.length > 0 && farms.every(isMarketFarm)
                  ? L("రైతు బజార్లు", "Rythu Bazaars")
                  : L("తాజా పొలాలు", "Fresh farms")}
              <span className="font-semibold text-[var(--dim)]">
                {placesCountLabel(farms)}
              </span>
              <span aria-hidden>⌃</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ---------- Backdrop / list layout (empty market, no results, no map) ---------- */
  return (
    <div className="relative min-h-[100dvh] pb-[104px]">
      {!mapUnavailable && (
        <div className="relative overflow-hidden">
          <img
            src={heroImg}
            alt={L(
              "ఆంధ్ర పొలాల చిత్రం — వరి పొలాలు, అరటి తోటలు, కొండల కింద ఊరి సంత",
              "Illustration of Andhra farmland — paddy fields, banana groves, a village market under the hills",
            )}
            className="h-44 w-full object-cover sm:h-56"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#14532d]/75 via-[#14532d]/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4">
            <div className="mx-auto w-full max-w-5xl">
              <h1 className="font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl">
                {L("నేరుగా రైతు దగ్గరే కొనండి", "Buy straight from the farmer")}
              </h1>
              <p className="mt-1 text-sm text-white/90">
                {L(
                  "మధ్యవర్తి లేడు, కమిషన్ లేదు. పొలం ఎక్కడుందో చూడండి, రైతుకు కాల్ చేయండి, నేరుగా కొనండి.",
                  "No middleman, no commission. See where the farm is, call the farmer, buy direct.",
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-5xl px-3">
        <div className={mapUnavailable ? "pt-[max(0.75rem,env(safe-area-inset-top))]" : "relative z-10 -mt-5"}>
          {searchBar}
          {chipsRow}
          <button
            type="button"
            onClick={toggleNearMe}
            aria-pressed={nearMe}
            className={`mt-1 w-full rounded-full px-4 py-2.5 text-sm font-bold shadow-md ring-1 ring-black/5 ${
              nearMe
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--glass)] text-[var(--text)] backdrop-blur-md"
            }`}
          >
            {L("📍 నాకు దగ్గరగా", "📍 Near me")}
          </button>
          {locMsg && <p className="mt-2 text-xs text-[var(--dim)]">{locMsg}</p>}
        </div>

        <div className="pb-8 pt-4">
          {query.isPending && (
            <p className="py-10 text-center text-[var(--dim)]">
              {L("తాజా పంట వస్తోంది…", "Loading fresh produce…")}
            </p>
          )}
          {query.error && (
            <div className="py-10 text-center">
              <p className="text-[var(--text)]">
                {L("ఇప్పుడు లోడ్ కాలేదు.", "Couldn't load just now.")}
              </p>
              <button
                type="button"
                onClick={() => query.refetch()}
                className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md"
              >
                {L("మళ్ళీ ప్రయత్నించండి", "Try again")}
              </button>
            </div>
          )}

          {isEmptyMarket && (
            <div className="py-8 text-center">
              <p className="text-5xl" aria-hidden>🌾</p>
              <p className="font-display mt-2 text-2xl font-extrabold text-[var(--text)]">
                {L("ఇంకా ఏ రైతూ పెట్టలేదు", "No farmer has posted yet")}
              </p>
              <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
                {L(
                  "రైతులు తమ పంట పెట్టినప్పుడు ఇక్కడ మ్యాప్‌లో కనిపిస్తుంది. మీరు ఏదైనా పండిస్తున్నారా — కూరగాయలు, పళ్ళు, గుడ్లు, పాలు? మీరే మొదటి పొలం పెట్టండి. రెండు నిమిషాలు చాలు, ఖర్చు ఏమీ లేదు.",
                  "When farmers post their produce it shows up here on the map. Do you grow anything — vegetables, fruit, eggs, milk? Post the first farm yourself. It takes two minutes and costs nothing.",
                )}
              </p>
              <button
                type="button"
                onClick={goSell}
                className="mt-5 rounded-full bg-[var(--turmeric)] px-7 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-[0_10px_24px_rgb(0_0_0/0.25)]"
              >
                {L("🌾 మీ పంట అమ్మండి — పొలం పెట్టండి", "🌾 Sell your produce — post your farm")}
              </button>
            </div>
          )}

          {!isEmptyMarket && !query.isPending && !query.error && listings.length === 0 && farms.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-5xl" aria-hidden>🔍</p>
              <p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">
                {search
                  ? L(`“${search}” కోసం ఏమీ దొరకలేదు`, `Nothing found for “${search}”`)
                  : L("ఏమీ దొరకలేదు", "Nothing found")}
              </p>
              <p className="mt-2 text-[var(--dim)]">
                {L(
                  "ఇంగ్లీషు పేరుతో ప్రయత్నించండి — టమాటాకు tomato అని వెతకండి.",
                  "Try the Telugu name too — for tomato, search టమాటా.",
                )}
              </p>
              <button
                type="button"
                onClick={() => onSearchTextChange("")}
                className="mt-4 rounded-full bg-[var(--surface)] px-6 py-2.5 font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
              >
                {L("శోధన తుడిచేయండి", "Clear search")}
              </button>
            </div>
          )}

          {(listings.length > 0 || bareFarms.length > 0) && (
            <>
              <h2 className="font-display text-lg font-extrabold text-[var(--text)]">
                {L(`${listings.length} వస్తువులు`, `${listings.length} items`)}
                {" · "}
                {placesCountLabel(farms)}
                {nearMe && buyerPos
                  ? L(" · దగ్గరవి ముందు", " · nearest first")
                  : L(" · తాజావి ముందు", " · freshest first")}
              </h2>
              <div ref={listRef} className="mt-3 flex flex-col gap-3">
                {sortedListings.map((listing) => cardFor(listing, "w-full"))}
                {bareFarms.map((f) => placeCardFor(f, "w-full"))}
              </div>

              <div className="mt-8 rounded-[1.75rem] bg-[var(--accent)] p-5 text-center shadow-lg">
                <p className="font-display text-xl font-extrabold text-white">
                  {L("మీరు రైతా?", "Are you a farmer?")}
                </p>
                <p className="mt-1 text-sm text-white/90">
                  {L(
                    "మీ పొలం, ఈరోజు పంట పెట్టండి. కొనేవారు నేరుగా మీకే కాల్ చేస్తారు — ప్రతి రూపాయి మీదే.",
                    "Post your farm and today's harvest. Buyers call you directly — every rupee is yours.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={goSell}
                  className="mt-3 rounded-full bg-white px-6 py-3 text-base font-extrabold text-[var(--accent)] shadow-md"
                >
                  {L("🌾 మీ పొలం పెట్టండి — ఉచితం", "🌾 Post your farm — free")}
                </button>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

function FarmDetailView({
  farmId,
  goHome,
}: {
  farmId: string;
  goHome: () => void;
}) {
  // READ-ONLY for every visitor (security fix, 2026-11-29): this page
  // used to carry public "Available today" / "Sold out" / "Back on
  // sale" toggle buttons and a "Remove" (delete) button under every
  // listing — with no login, ANY visitor (including a competitor)
  // could mark another farmer's crop sold out, put it back on sale, or
  // delete it. All of those DIRECT controls are gone. What every
  // listing carries instead is the WhatsApp-request pills (sold out /
  // back in stock, edit, delete — ListingRequestActions): they only
  // open a pre-filled WhatsApp message to the admin, who verifies the
  // sender against the farm's phone and applies the change directly
  // in Supabase. A listing's availability now changes only two ways:
  // it is "available today" for the day it was posted/confirmed, or
  // the farm's owner asks on WhatsApp and the pilot admin updates it.
  // Supabase RLS was tightened the same way (see SUPABASE-SETUP.sql):
  // the public app can read + post new rows, never update or delete
  // existing ones.
  const { lang, L } = useLang();
  const query = useQuery({
    queryKey: ["farm", farmId],
    queryFn: () => getFarm({ farmId }),
  });

  const farm = query.data?.farm ?? null;
  const listings = query.data?.listings ?? [];
  const today = query.data?.today ?? "";
  const dir = farm ? directionsUrl(farm) : null;
  // Crowd-correction agreement for this farm's listings (same
  // summary as the home sheet; a missing table just yields empty).
  const [correctionSummary, setCorrectionSummary] =
    useState<CorrectionSummary>(new Map());
  const [correctionRefresh, setCorrectionRefresh] = useState(0);
  const listingIdsKey = listings.map((l) => l.id).join(",");
  useEffect(() => {
    if (listings.length === 0) return;
    let cancelled = false;
    getCorrectionSummary(listings.map((l) => l.id))
      .then((m) => {
        if (!cancelled) setCorrectionSummary(m);
      })
      .catch(() => {
        /* empty summary — page unaffected */
      });
    return () => {
      cancelled = true;
    };
    // listings is re-derived from query.data; the id string is the
    // stable trigger — re-running on every render would refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingIdsKey, correctionRefresh]);

  return (
    <div className="mx-auto max-w-3xl pb-10 sm:px-4">
      {query.isPending && (
        <p className="py-16 text-center text-[var(--dim)]">
          {L("పొలం వస్తోంది…", "Loading the farm…")}
        </p>
      )}
      {query.error && (
        <div className="px-4 py-16 text-center">
          <p className="text-[var(--text)]">
            {L("ఈ పొలం లోడ్ కాలేదు.", "This farm couldn't load.")}
          </p>
          <button
            type="button"
            onClick={() => query.refetch()}
            className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md"
          >
            {L("మళ్ళీ ప్రయత్నించండి", "Try again")}
          </button>
        </div>
      )}
      {!query.isPending && !query.error && !farm && (
        <div className="px-4 py-16 text-center">
          <button
            type="button"
            onClick={goHome}
            className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg shadow-md ring-1 ring-black/5"
            aria-label={L("అన్ని పొలాలకు వెనక్కి", "Back to all farms")}
          >
            ←
          </button>
          <p className="text-[var(--dim)]">
            {L("ఈ పొలం ఇప్పుడు లేదు.", "This farm isn't here any more.")}
          </p>
        </div>
      )}

      {farm && (
        <>
          {/* Profile-style photo header */}
          <div className="relative">
            <img
              src={farm.farmPhotoUrl ?? heroImg}
              alt={
                farm.farmPhotoUrl
                  ? L(
                      `${locationLine(farm, lang)} లో ${farm.farmerName} పొలం`,
                      `${farm.farmerName}'s farm in ${locationLine(farm, lang)}`,
                    )
                  : L("ఆంధ్ర పొలాల చిత్రం", "Illustration of Andhra farmland")
              }
              className="h-60 w-full object-cover sm:h-72 sm:rounded-b-[2rem]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14532d]/70 via-transparent to-[#14532d]/25 sm:rounded-b-[2rem]" />
            <button
              type="button"
              onClick={goHome}
              aria-label={L("అన్ని పొలాలకు వెనక్కి", "Back to all farms")}
              className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full bg-[var(--glass)] text-lg font-bold text-[var(--text)] shadow-lg backdrop-blur-md"
            >
              ←
            </button>
            <LangToggle className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] shadow-lg" />
            <div className="absolute inset-x-0 bottom-0 p-4">
              <h1 className="font-display text-3xl font-extrabold text-white drop-shadow">
                {farm.farmerName}
                <VerifiedTick farm={farm} />
              </h1>
              <p className="mt-0.5 font-semibold text-white/90">
                📍 {locationLine(farm, lang)}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <VerifiedPill farm={farm} />
                {isMarketFarm(farm) && (
                  <span className="inline-block rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#14532d] shadow">
                    {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
                  </span>
                )}
                {isMarketFarm(farm) &&
                  (listings.length > 0 ? (
                    <PricesAvailableBadge count={listings.length} />
                  ) : (
                    <NoPricesBadge />
                  ))}
                {/* Hyderabad market pages say what their prices are:
                    Agmarknet modal prices dated 9 Dec 2026, not
                    today's retail prices — the same note as the
                    Hyderabad section on the home sheet. */}
                {isMarketFarm(farm) && marketPriceSource(farm, lang) && (
                  <span className="inline-block rounded-full bg-[#fff7e0] px-3 py-1 text-xs font-bold text-[#6b4e00] shadow ring-1 ring-[#b7791f]/40">
                    {marketPriceSource(farm, lang)}
                    {" · "}
                    {marketPriceDate(farm, lang) ?? ""}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="px-4">
            {/* Big round action buttons, Snapchat-profile style */}
            <div className="flex items-start justify-center gap-8 py-5">
              {!farm.hidePhone && hasPhone(farm) && (
                <a
                  href={`tel:+91${farm.phone}`}
                  aria-label={L(`${farm.farmerName} కు కాల్ చేయండి`, `Call ${farm.farmerName}`)}
                  className="flex w-20 flex-col items-center gap-1.5"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-2xl text-white shadow-[0_10px_24px_rgb(0_0_0/0.25)]">
                    📞
                  </span>
                  <span className="text-xs font-bold text-[var(--text)]">
                    {L("కాల్ చేయండి", "Call")}
                  </span>
                </a>
              )}
              {hasPhone(farm) && (
              <a
                href={whatsappUrl(farm.phone, lang)}
                target="_blank"
                rel="noopener"
                aria-label={L(`${farm.farmerName} కు WhatsApp చేయండి`, `WhatsApp ${farm.farmerName}`)}
                className="flex w-20 flex-col items-center gap-1.5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] shadow-[0_10px_24px_rgb(0_0_0/0.25)]">
                  <WhatsAppGlyph size={27} color="#ffffff" />
                </span>
                <span className="text-xs font-bold text-[var(--text)]">
                  WhatsApp
                </span>
              </a>
              )}
              {dir && (
                <a
                  href={dir}
                  target="_blank"
                  rel="noopener"
                  aria-label={L(`${farm.farmerName} పొలానికి దారి`, `Directions to ${farm.farmerName}'s farm`)}
                  className="flex w-20 flex-col items-center gap-1.5"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface)] text-2xl shadow-[0_10px_24px_rgb(0_0_0/0.25)] ring-1 ring-black/5">
                    🧭
                  </span>
                  <span className="text-xs font-bold text-[var(--text)]">
                    {L("దారి", "Directions")}
                  </span>
                </a>
              )}
              <a
                href={placeShareUrl(farm, lang)}
                target="_blank"
                rel="noopener"
                aria-label={L(`${farm.farmerName} ను WhatsApp లో పంచుకోండి`, `Share ${farm.farmerName} on WhatsApp`)}
                className="flex w-20 flex-col items-center gap-1.5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface)] text-2xl shadow-[0_10px_24px_rgb(0_0_0/0.25)] ring-1 ring-black/5">
                  ↗️
                </span>
                <span className="text-xs font-bold text-[var(--text)]">
                  {L("పంచుకోండి", "Share")}
                </span>
              </a>
            </div>
            {farm.hidePhone ? (
              <NumberHiddenNote className="-mt-1 text-center text-sm" />
            ) : hasPhone(farm) ? (
              <p className="-mt-1 text-center text-sm text-[var(--dim)]">
                {L("మొబైల్ నంబర్:", "Mobile number:")} {farm.phone}
              </p>
            ) : null}

            <h2 className="font-display mt-6 text-xl font-extrabold text-[var(--text)]">
              {L(`ఇప్పుడు అమ్ముతున్నవి (${listings.length})`, `Selling now (${listings.length})`)}
            </h2>
            <div className="mt-3 space-y-3">
              {listings.map((listing) => (
                <div
                  key={listing.id}
                  className="rounded-[1.5rem] bg-[var(--surface)] p-3 shadow-[0_8px_24px_rgb(0_0_0/0.10)] ring-1 ring-black/5"
                >
                  <div className="flex gap-3">
                    {listing.photoUrl ? (
                      <img
                        src={listing.photoUrl}
                        alt={productName(listing, lang)}
                        className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-alt)]">
                        <span className="font-display text-3xl font-bold text-[var(--accent)]">
                          {productName(listing, lang).charAt(0)}
                        </span>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-[var(--text)]">
                          {listing.productTe ? (
                            <>
                              {lang === "en" ? listing.productEn : listing.productTe}
                              <span className="ml-1 text-sm font-semibold text-[var(--dim)]">
                                {lang === "en" ? listing.productTe : listing.productEn}
                              </span>
                            </>
                          ) : (
                            listing.productEn
                          )}
                        </h3>
                        <AvailabilityBadge listing={listing} today={today} />
                      </div>
                      <p className="font-display text-lg font-extrabold text-[var(--terra)]">
                        ₹{listing.priceInr.toLocaleString("en-IN")}{" "}
                        <span className="text-xs font-semibold text-[var(--dim)]">
                          {unitLabel(listing.unit as Unit, lang)}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--dim)]">
                        {isMarketFarm(farm) && marketPriceDate(farm, lang)
                          ? lang === "en"
                            ? `Prices dated ${marketPriceDate(farm, lang)}`
                            : `ధరల తేదీ: ${marketPriceDate(farm, lang)}`
                          : postedLabel(listing.createdAt, today, lang)}
                      </p>
                      {/* Price freshness + crowd correction: checked
                          badge, buyer-corrected mark, ready flag. */}
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <CheckedBadge listing={listing} today={today} />
                        <CorrectionReadyNote entry={correctionSummary.get(listing.id)} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                    {/* Actions on a listing here: Share, plus the
                        per-crop owner-request pills — "Mark as sold
                        out" / "Mark back in stock", "✏️ Edit" and
                        "🗑️ Delete" — that ONLY open WhatsApp to the
                        admin (listingRequestUrl). There is still no
                        in-app sold-out toggle, edit or delete, so no
                        visitor can change another farmer's listing
                        (see FarmDetailView). */}
                    <a
                      href={listingShareUrl(listing, lang)}
                      target="_blank"
                      rel="noopener"
                      aria-label={L(
                        `${productName(listing, lang)} ను WhatsApp లో పంచుకోండి`,
                        `Share ${listing.productEn} on WhatsApp`,
                      )}
                      className="rounded-full bg-[#d9f6e2] px-3.5 py-1.5 text-sm font-bold text-[#0d6e2e]"
                    >
                      {L("↗️ పంచుకోండి", "↗️ Share")}
                    </a>
                    <ListingRequestActions listing={listing} />
                    {/* Crowd correction: "Wrong price?" opens the
                        correction sheet — it never changes the price
                        on its own. */}
                    <WrongPriceButton
                      listing={listing}
                      correction={correctionSummary.get(listing.id)}
                      onSubmitted={() => setCorrectionRefresh((v) => v + 1)}
                    />
                  </div>
                </div>
              ))}
              {listings.length === 0 && (
                <div className="rounded-[1.5rem] bg-[var(--surface)] p-5 text-center shadow-[0_8px_24px_rgb(0_0_0/0.10)] ring-1 ring-black/5">
                  <p className="text-4xl" aria-hidden>
                    {isMarketFarm(farm) ? "🏪" : "🌾"}
                  </p>
                  <p className="font-display mt-2 text-lg font-extrabold text-[var(--text)]">
                    {L("ఇంకా ఏ వస్తువులూ పెట్టలేదు", "No listings yet")}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
                    {isMarketFarm(farm)
                      ? farm.hidePhone
                        ? L(
                            "ఈ రైతు బజార్ ధరలు ఇంకా పెట్టలేదు — WhatsApp లో ఈరోజు ధరలు అడగండి.",
                            "This Rythu Bazaar hasn't posted its prices yet — ask about today's prices on WhatsApp.",
                          )
                        : L(
                            "ఈ రైతు బజార్ ధరలు ఇంకా పెట్టలేదు — పైన ఉన్న నంబర్‌కు కాల్ చేసి ఈరోజు ధరలు అడగండి.",
                            "This Rythu Bazaar hasn't posted its prices yet — call the number above to ask about today's prices.",
                          )
                      : farm.hidePhone
                        ? L(
                            "ఇప్పుడు ఏమీ పెట్టలేదు — రైతుకు WhatsApp చేసి తర్వాత ఏమి వస్తుందో అడగండి.",
                            "Nothing posted right now — message the farmer on WhatsApp and ask what's coming next.",
                          )
                        : L(
                            "ఇప్పుడు ఏమీ పెట్టలేదు — రైతుకు కాల్ చేసి తర్వాత ఏమి వస్తుందో అడగండి.",
                            "Nothing posted right now — call the farmer and ask what's coming next.",
                          )}
                  </p>
                  {isMarketFarm(farm) && (
                    <>
                      <p className="mt-3 text-sm font-bold text-[var(--text)]">
                        {L(
                          "ఇక్కడ ధర పెట్టిన మొదటి వారు మీరే అవ్వండి",
                          "Be the first to post a price here",
                        )}
                      </p>
                      <a
                        href={whatsappPostUrl(lang)}
                        target="_blank"
                        rel="noopener"
                        aria-label={L(
                          `${farm.farmerName} కోసం WhatsApp లో ధర పెట్టండి`,
                          `Post a price for ${farm.farmerName} on WhatsApp`,
                        )}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#d9f6e2] px-4 py-2 text-sm font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
                      >
                        <WhatsAppGlyph size={16} color="#25d366" />
                        {L("WhatsApp లో పెట్టండి", "Post on WhatsApp")}
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* No "add an item to this farm" button on the public farm
                page any more: with no login, it let any visitor post
                onto someone else's farm. Posting a NEW item to your own
                farm still works from the Account tab / Sell flow
                (inserts stay allowed); changing or removing an item
                that is already up goes through WhatsApp + admin. */}
            <div className="mt-5 rounded-[1.25rem] bg-[var(--surface-alt)] p-4 text-center ring-1 ring-black/5">
              <p className="text-sm font-bold text-[var(--text)]">
                {L(
                  "మీ పొలమా? వస్తువు అయిపోయిందా, ధర మార్చాలా, తీసేయాలా?",
                  "Your farm? Sold out, price change, or take an item down?",
                )}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs font-semibold text-[var(--dim)]">
                {L(
                  "ఇక్కడ ఎవరూ మీ వస్తువులను మార్చలేరు — మీరు తప్ప ఎవరూ మార్చకుండా ఉండటానికే ఈ జాగ్రత్త. మార్పు కావాలంటే WhatsApp లో చెప్పండి, మేము మీ కోసం మారుస్తాము.",
                  "No one can change your items from this page — that's deliberate, so nobody else can change them either. Message us on WhatsApp and we'll update it for you.",
                )}
              </p>
              <a
                href={whatsappPostUrl(lang)}
                target="_blank"
                rel="noopener"
                aria-label={L(
                  "మార్పు కోసం WhatsApp లో చెప్పండి",
                  "Ask for a change on WhatsApp",
                )}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-extrabold text-[#14532d] shadow ring-1 ring-black/10"
              >
                <WhatsAppGlyph size={16} color="#25d366" />
                WhatsApp
              </a>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Invisible visit recorder — mounted once at the App root so EVERY
 * page load counts exactly once, even if the visitor never opens
 * the Account tab. It calls recordVisitAndGetTotal (whose module-
 * level guard in supabaseApi.ts ensures one insert per load) and
 * discards the total; the visible line lives only in VisitCounter
 * at the bottom of the Account tab. Fires after a short delay,
 * entirely off the listings/map path, and fails silently.
 */
function VisitRecorder() {
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      recordVisitAndGetTotal().catch(() => {
        /* silent by design */
      });
      void cancelled;
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  return null;
}

/**
 * The visit counter — deliberately just a small, quiet line at the
 * very bottom of the Account tab (నా ఖాతా), below My farms / Sell /
 * settings. The user first asked for "just a tooltip at the bottom"
 * and then clarified it belongs in the Account section bottom, NOT
 * on the home page — buyers on the home page never see it.
 *
 * Counting itself happens in VisitRecorder at the App root (one
 * anonymous insert per page load into public.visits). This component
 * only READS the total via recordVisitAndGetTotal — the module-level
 * guard means opening the Account tab never double-counts the load;
 * it shows: "👀 128 people visited FarmNest".
 *
 * It fires in an effect AFTER the main content has started loading
 * (a short delay, entirely off the listings/map path), and while
 * the count is loading — or if it cannot load at all (offline, or
 * the visits table not set up yet) — it renders NOTHING: no "0"
 * flash, no placeholder, no error.
 */
function VisitCounter() {
  const { L } = useLang();
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    // No component-level once-guard on purpose: the insert-once
    // protection lives in recordVisitAndGetTotal (module-level), so
    // a remount (tab switch, StrictMode re-run) simply re-reads the
    // total without ever counting this load twice.
    let cancelled = false;
    const timer = setTimeout(() => {
      recordVisitAndGetTotal()
        .then((n) => {
          if (!cancelled && n !== null) setTotal(n);
        })
        .catch(() => {
          /* a failed count is silent by design */
        });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  if (total === null) return null;
  return (
    <p className="py-3 text-center text-xs font-semibold text-[var(--dim)]">
      {L(
        `👀 ${total} మంది ${APP_CONFIG.appName} ను సందర్శించారు`,
        total === 1
          ? `👀 1 person visited ${APP_CONFIG.appName}`
          : `👀 ${total} people visited ${APP_CONFIG.appName}`,
      )}
    </p>
  );
}

/* ---------- Floating bottom navigation (light pill, EN/TE) ---------- */

function BasketIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l4-6M19 9l-4-6M3 9h18l-1.6 9.2a2 2 0 0 1-2 1.8H6.6a2 2 0 0 1-2-1.8L3 9Z" /><path d="M9 13v3M12 13v3M15 13v3" /></svg>
  );
}
function GridIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.8" /><rect x="13" y="4" width="7" height="7" rx="1.8" /><rect x="4" y="13" width="7" height="7" rx="1.8" /><rect x="13" y="13" width="7" height="7" rx="1.8" /></svg>
  );
}
function PersonIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" /></svg>
  );
}
function FarmPinIcon() {
  return (
    <span className="relative flex h-8 w-8 items-center justify-center" aria-hidden="true">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="#22c55e" stroke="#15803d" strokeWidth="0.8" aria-hidden="true"><path d="M12 22s7-6.1 7-11.2C19 6.4 15.9 3 12 3S5 6.4 5 10.8C5 15.9 12 22 12 22Z" /></svg>
      <svg className="absolute left-1/2 top-[5px] -translate-x-1/2" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 21v-8" /><path d="M12 13c0-3.5-2.6-5.5-6.5-5.5 0 4 2.2 6 6.5 5.5ZM12 11c0-3 2.2-4.8 5.8-4.8 0 3.5-1.9 5.3-5.8 4.8Z" fill="#fff" stroke="none" /></svg>
    </span>
  );
}

function BottomNav({ active, onChange }: { active: BottomTab; onChange: (tab: BottomTab) => void }) {
  const { lang, L } = useLang();
  // The warm red-orange pill follows whichever tab is active — it is not
  // pinned to the centre map button. The bar itself is light cream
  // (no black anywhere): inactive tabs are dark green / warm grey.
  const pill = (isActive: boolean) =>
    isActive
      ? "bg-[#e64a1f] text-white shadow-[0_0_26px_rgb(230_74_31/0.55),inset_0_1px_0_rgb(255_255_255/0.35)] ring-2 ring-[#ff7a4d]/70"
      : "text-[#6f6455]";
  const side = (tab: BottomTab, label: string, icon: ReactNode) => {
    const isActive = active === tab;
    return (
      <button
        key={tab}
        type="button"
        onClick={() => onChange(tab)}
        aria-label={label}
        aria-current={isActive ? "page" : undefined}
        className={`flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-1.5 text-[11px] font-bold leading-none transition-all duration-200 ${pill(isActive)}`}
      >
        <span className={isActive ? "text-white" : "text-[#14532d]"}>{icon}</span>
        <span className="whitespace-nowrap">{label}</span>
      </button>
    );
  };
  const mapActive = active === "map";
  return (
    <nav aria-label={L("ప్రధాన మెను", "Main menu")} className="fixed inset-x-3 bottom-[max(0.7rem,env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[540px]">
      <div className="flex items-center gap-0.5 rounded-[2.2rem] bg-[#fffdf4] px-1.5 py-1.5 shadow-[0_18px_44px_rgb(0_0_0/0.35)] ring-1 ring-black/10">
        {/* WhatsApp slot (replaces the old duplicate Search tab — the
            top search bar is the only search now). This is a link, not
            a tab: tapping it opens WhatsApp with the same pre-filled
            posting message as the WhatsApp posting pill. */}
        <a
          href={whatsappPostUrl(lang)}
          target="_blank"
          rel="noopener"
          aria-label={L(
            "వాట్సాప్ — మీ పంట వివరాలు WhatsApp లో పంపండి",
            "WhatsApp — send your crop details on WhatsApp",
          )}
          className={`flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-1.5 text-[11px] font-bold leading-none transition-all duration-200 ${pill(false)}`}
        >
          <WhatsAppGlyph size={24} />
          <span className="whitespace-nowrap">{L("వాట్సాప్", "WhatsApp")}</span>
        </a>
        {side("goods", L("పంటలు", "Crops"), <BasketIcon />)}
        <button
          type="button"
          onClick={() => onChange("map")}
          aria-label={L("మ్యాప్", "Map")}
          aria-current={mapActive ? "page" : undefined}
          className={`mx-0.5 flex min-h-[62px] flex-[1.25] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-[12px] font-extrabold leading-none transition-all duration-200 ${pill(mapActive)}`}
        >
          <FarmPinIcon />
          <span className="whitespace-nowrap">{L("మ్యాప్", "Map")}</span>
        </button>
        {side("farmdex", L("పంటల జాబితా", "Crop list"), <GridIcon />)}
        {side("account", L("నా ఖాతా", "Account"), <PersonIcon />)}
      </div>
    </nav>
  );
}

function TabShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-3xl px-4 pb-[118px] pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-extrabold leading-tight text-[var(--text)]">{title}</h1>
          {sub && <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{sub}</p>}
        </div>
        <LangToggle className="mt-1 shrink-0" />
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function GoodsTabView({ goFarm, onShowOnMap }: { goFarm: (id: string) => void; onShowOnMap: (farmId: string) => void }) {
  const { L } = useLang();
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 300 }) });
  const listings = query.data?.listings ?? [];
  const today = query.data?.today ?? "";
  return (
    <TabShell title={L("పంటలు", "Crops")} sub={L("అమ్మకానికి ఉన్నవన్నీ — ఈరోజువి ముందు", "Everything on sale — today's first")}>
      {query.isPending && <p className="py-8 text-center text-[var(--dim)]">{L("పంటలు వస్తున్నాయి…", "Loading crops…")}</p>}
      {query.error && (<div className="py-8 text-center"><p className="text-[var(--text)]">{L("ఇప్పుడు లోడ్ కాలేదు.", "Couldn't load just now.")}</p><button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md">{L("మళ్ళీ ప్రయత్నించండి", "Try again")}</button></div>)}
      {!query.isPending && !query.error && listings.length === 0 && (<div className="py-8 text-center"><p className="text-5xl" aria-hidden>🌾</p><p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">{L("ఇంకా ఏ పంటా పెట్టలేదు", "No crops posted yet")}</p><p className="mt-2 text-[var(--dim)]">{L("రైతులు పెట్టిన వెంటనే ఇక్కడ కనిపిస్తాయి.", "They'll appear here as soon as farmers post.")}</p></div>)}
      {listings.length > 0 && (<><p className="text-sm font-bold text-[var(--dim)]">{L(`${listings.length} వస్తువులు · ${new Set(listings.map((l) => l.farm.id)).size} పొలాలు`, `${listings.length} items · ${new Set(listings.map((l) => l.farm.id)).size} farms`)}</p><div className="mt-3 flex flex-col gap-3">{listings.map((l) => (<ListingCard key={l.id} listing={l} today={today} selected={false} distanceKm={null} onSelectFarm={onShowOnMap} onOpenFarm={goFarm} className="w-full" marketItemCount={isMarketFarm(l.farm) ? listings.filter((x) => x.farm.id === l.farm.id).length : undefined} />))}</div></>)}
    </TabShell>
  );
}

function FarmdexTabView({ onPick }: { onPick: (productTe: string) => void }) {
  const { lang, L } = useLang();
  return (
    <TabShell title={L("పంటల జాబితా", "Crop list")} sub={L("ఏ పంట కావాలో నొక్కండి — ఆ పంట అమ్మే పొలాలు చూపిస్తాం", "Tap the crop you want — we'll show farms selling it")}>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {PRODUCTS.map((p) => (
          <button key={p.en} type="button" onClick={() => onPick(lang === "en" ? p.en : p.te)} aria-label={L(`${p.te} అమ్మే పొలాలు వెతకండి`, `Find farms selling ${p.en}`)} className="flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-[1.4rem] bg-[var(--surface)] p-3 text-center shadow-sm ring-1 ring-black/5">
            <span aria-hidden className="text-[34px] leading-none">{productEmoji(p.en)}</span>
            <span className="font-display text-[15px] font-extrabold leading-tight text-[var(--text)]">{lang === "en" ? p.en : p.te}</span>
            <span className="text-[11px] font-semibold leading-tight text-[var(--dim)]">{lang === "en" ? p.te : p.en}</span>
          </button>
        ))}
      </div>
    </TabShell>
  );
}

function AccountTabView({ goSell, goFarm, goAdd }: { goSell: () => void; goFarm: (id: string) => void; goAdd: (id: string, name: string) => void }) {
  const { lang, L } = useLang();
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 300 }) });
  const farms = useMemo(() => { const seen = new Map<string, Farm>(); for (const l of query.data?.listings ?? []) if (!seen.has(l.farm.id)) seen.set(l.farm.id, l.farm); return [...seen.values()]; }, [query.data]);
  const countFor = (farmId: string) => (query.data?.listings ?? []).filter((l) => l.farm.id === farmId).length;
  return (
    <TabShell title={L("నా ఖాతా", "My account")} sub={L("నా పొలాలు, నా వస్తువులు", "My farms, my items")}>
      <button type="button" onClick={goSell} aria-label={L("మీ పంట అమ్మండి — కొత్త పొలం పెట్టండి", "Sell your produce — post a new farm")} className="w-full rounded-full bg-[var(--turmeric)] px-6 py-4 text-lg font-extrabold text-[#3a2a05] shadow-[0_12px_28px_rgb(0_0_0/0.22)]">{L("+ అమ్మండి — మీ పొలం పెట్టండి", "+ Sell — post your farm")}</button>
      <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">{L("ఉచితం · రెండు నిమిషాలు చాలు · కొనేవారు నేరుగా మీకే కాల్ చేస్తారు", "Free · takes two minutes · buyers call you directly")}</p>
      <h2 className="font-display mt-6 text-lg font-extrabold text-[var(--text)]">{L("నా పొలాలు", "My farms")}</h2>
      {query.isPending && <p className="py-6 text-center text-[var(--dim)]">{L("వస్తున్నాయి…", "Loading…")}</p>}
      {!query.isPending && farms.length === 0 && (<div className="mt-3 rounded-[1.5rem] bg-[var(--surface)] p-5 text-center shadow-sm ring-1 ring-black/5"><p className="text-4xl" aria-hidden>🌾</p><p className="font-display mt-2 font-extrabold text-[var(--text)]">{L("ఇంకా మీ పొలం పెట్టలేదు", "You haven't posted a farm yet")}</p><p className="mt-1 text-sm text-[var(--dim)]">{L("పైన ఉన్న పసుపు బటన్ నొక్కి మీ మొదటి పొలం పెట్టండి.", "Tap the yellow button above to post your first farm.")}</p></div>)}
      <div className="mt-3 flex flex-col gap-3">
        {farms.map((f) => (
          <div key={f.id} className="rounded-[1.5rem] bg-[var(--surface)] p-3 shadow-sm ring-1 ring-black/5">
            <div className="flex items-center gap-3">
              {f.farmPhotoUrl ? (<img src={f.farmPhotoUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" loading="lazy" />) : (<span className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold text-white">{f.farmerName.charAt(0)}</span>)}
              <div className="min-w-0 flex-1"><p className="font-display truncate text-lg font-extrabold text-[var(--text)]">{f.farmerName}<VerifiedTick farm={f} /></p><p className="truncate text-sm font-semibold text-[var(--dim)]">📍 {locationLine(f, lang)} · {L(`${countFor(f.id)} వస్తువులు`, `${countFor(f.id)} items`)}</p>{f.hidePhone ? <NumberHiddenNote /> : hasPhone(f) ? <p className="text-sm text-[var(--dim)]">{f.phone}</p> : null}</div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => goFarm(f.id)} aria-label={L(`${f.farmerName} పొలం చూడండి`, `View ${f.farmerName}'s farm`)} className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white">{L("పొలం చూడండి", "View farm")}</button>
              <button type="button" onClick={() => goAdd(f.id, f.farmerName)} aria-label={L(`${f.farmerName} పొలానికి వస్తువు చేర్చండి`, `Add an item to ${f.farmerName}'s farm`)} className="flex-1 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-extrabold text-[var(--text)]">{L("+ వస్తువు చేర్చండి", "+ Add item")}</button>
            </div>
          </div>
        ))}
      </div>
      {/* Very bottom of the Account tab — the quiet visit counter
          line, below My farms and everything else. Only visible
          when the Account tab is open; never on the home page. */}
      <div className="mt-8 border-t border-[var(--border)] pt-2">
        <VisitCounter />
      </div>
    </TabShell>
  );
}

/**
 * Hidden admin decoder — reached ONLY via #/admin/decode (not linked
 * from the bottom nav, home, or any public screen). Pardha pastes an
 * Owner code from a WhatsApp sold-out / back-in-stock message plus
 * the secret word; unscrambling happens entirely in this browser,
 * the secret is held in memory only (never stored, never sent
 * anywhere) and is wiped when he leaves / clears. It shows the farm
 * phone hidden inside the code so he can compare it with the
 * WhatsApp sender. The scramble is basic obfuscation by design (see
 * ownerCrypto.ts) — the sender-number comparison is the real check.
 */
function AdminDecodeView({ goHome }: { goHome: () => void }) {
  const { L } = useLang();
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [result, setResult] = useState<{ phone: string; listingId: string } | null>(null);
  const [error, setError] = useState("");

  const clearAll = () => {
    setCode("");
    setSecret("");
    setResult(null);
    setError("");
  };

  const decode = () => {
    setError("");
    setResult(null);
    if (!code.trim()) { setError(L("ముందు ID అతికించండి.", "Paste the ID first.")); return; }
    if (!secret.trim()) { setError(L("రహస్య పదం రాయండి.", "Type the secret word.")); return; }
    try {
      setResult(parseOwnerCode(extractOwnerCode(code), secret));
    } catch {
      setError(L("ఆ కోడ్ తెరుచుకోలేదు — కోడ్ మొత్తం కాపీ చేశారా, రహస్య పదం సరైనదేనా చూడండి.", "Couldn't unscramble that code — check the full code was copied and the secret word is right."));
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => { clearAll(); goHome(); }}
          aria-label={L("వెనక్కి వెళ్ళండి", "Go back")}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
        >
          ←
        </button>
        <LangToggle />
      </div>
      <h1 className="font-display text-3xl font-extrabold text-[var(--text)]">
        {L("🔐 ID డీకోడర్", "🔐 ID decoder")}
      </h1>
      <p className="mt-2 rounded-[1rem] bg-[#fff3d6] p-3 text-sm font-bold text-[#6b4e00] ring-1 ring-[#e8cf8a]">
        {L(
          "అడ్మిన్ కోసం మాత్రమే — ఈ పేజీని గానీ, రహస్య పదాన్ని గానీ ఎవరితోనూ పంచుకోవద్దు.",
          "Admin only — do not share this page or the secret word with anyone.",
        )}
      </p>
      <p className="mt-2 text-sm text-[var(--dim)]">
        {L(
          "WhatsApp సందేశంలోని “ID” ను అతికించి, రహస్య పదం రాయండి. డీకోడ్ ఈ ఫోన్‌లోనే జరుగుతుంది — రహస్య పదం ఎక్కడికీ పంపబడదు, సేవ్ అవ్వదు. వచ్చిన ఫోన్ నంబర్‌ను WhatsApp పంపినవారి నంబర్‌తో పోల్చండి: ఒకటే అయితే అతనే నిజమైన అమ్మకందారు.",
          "Paste the “ID” from the WhatsApp message and type the secret word. Decoding happens on this phone only — the secret is never sent anywhere and never saved. Compare the phone number you get with the WhatsApp sender's number: if they match, it's the real seller.",
        )}
      </p>
      <label className="mt-5 block text-sm font-bold text-[var(--text)]" htmlFor="owner-code-input">
        {L("ID (లేదా మొత్తం WhatsApp సందేశం)", "ID (or the whole WhatsApp message)")}
      </label>
      <textarea
        id="owner-code-input"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={5}
        placeholder={L("ID: …", "ID: …")}
        className="mt-1 w-full rounded-[1rem] bg-white p-3 text-sm text-[var(--text)] shadow-sm ring-1 ring-[var(--border)]"
      />
      <label className="mt-4 block text-sm font-bold text-[var(--text)]" htmlFor="owner-secret-input">
        {L("రహస్య పదం (సేవ్ అవ్వదు)", "Secret word (never saved)")}
      </label>
      <input
        id="owner-secret-input"
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        placeholder={L("రహస్య పదం రాయండి", "Type the secret word")}
        className="mt-1 w-full rounded-[1rem] bg-white p-3 text-sm text-[var(--text)] shadow-sm ring-1 ring-[var(--border)]"
      />
      {error && (
        <p role="alert" className="mt-3 rounded-[1rem] bg-[#fde8e0] p-3 text-sm font-bold text-[#8c2b12]">
          {error}
        </p>
      )}
      {result && (
        <div className="mt-3 rounded-[1rem] bg-[#d9f6e2] p-4 ring-1 ring-[#9ed9ae]">
          <p className="text-sm font-bold text-[#0d6e2e]">{L("కోడ్‌లో దాగిన పొలం ఫోన్:", "Farm phone hidden in the code:")}</p>
          <p className="font-display mt-1 text-3xl font-extrabold tracking-wide text-[#14532d]">{result.phone}</p>
          <p className="mt-2 text-sm font-semibold text-[var(--text)]">
            {L("వస్తువు ID:", "Listing ID:")} <span className="break-all font-mono text-xs">{result.listingId}</span>
          </p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            {L(
              "ఇప్పుడు WhatsApp పంపినవారి నంబర్ చూడండి — ఈ నంబర్‌తో సరిపోలితేనే Supabase లో మార్చండి. సరిపోలకపోతే వదిలేయండి.",
              "Now check the WhatsApp sender's number — only update Supabase if it matches this number. If it doesn't match, ignore the request.",
            )}
          </p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={decode}
          className="rounded-full bg-[#14532d] px-5 py-2.5 text-sm font-extrabold text-white shadow-md"
        >
          {L("🔓 డీకోడ్ చేయండి", "🔓 Decode")}
        </button>
        <button
          type="button"
          onClick={clearAll}
          className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[var(--leaf)] shadow-sm ring-1 ring-[var(--leaf)]/40"
        >
          {L("అన్నీ తుడిచేయండి", "Clear everything")}
        </button>
      </div>
      <p className="mt-3 text-xs text-[var(--dim)]">
        {L(
          "రహస్య పదం ఒక్క చిన్న పదం మాత్రమే — అది మీకు చెప్పబడింది. పాత RSA ప్రైవేట్ కీ ఇక పనిచేయదు, దాన్ని పారేయవచ్చు.",
          "The secret is a single short word — it was told to you when this was set up. The old RSA private key no longer works and can be thrown away.",
        )}
      </p>
    </main>
  );
}

export function App() {
  const { L } = useLang();
  const [view, setView] = useState<View>({ kind: "home" });
  const [tab, setTab] = useState<BottomTab>("map");
  // One search text shared by the top search bar, the crop catalogue and
  // the map: a crop picked in the list opens the map filtered to the same
  // farms, instead of the map starting over with every farm.
  const [searchText, setSearchText] = useState("");
  const [mapFocusFarmId, setMapFocusFarmId] = useState<string | null>(null);
  // Hidden admin decoder: only when the URL is #/admin/decode (or
  // /admin/decode / ?admin=decode) — never linked from any public UI.
  const [isAdminDecode, setIsAdminDecode] = useState<boolean>(() => {
    try {
      return (
        window.location.hash.replace(/\/$/, "") === "#/admin/decode" ||
        window.location.pathname.replace(/\/$/, "").endsWith("/admin/decode") ||
        new URLSearchParams(window.location.search).get("admin") === "decode"
      );
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const onHash = () =>
      setIsAdminDecode(
        window.location.hash.replace(/\/$/, "") === "#/admin/decode",
      );
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, tab]);

  const goFarm = (farmId: string) => setView({ kind: "farm", farmId });
  const goSell = () => setView({ kind: "sell" });
  const changeTab = (next: BottomTab) => { setTab(next); setView({ kind: "home" }); };

  if (isAdminDecode) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <VisitRecorder />
        <AdminDecodeView
          goHome={() => {
            try { window.location.hash = ""; } catch { /* ignore */ }
            setIsAdminDecode(false);
            setView({ kind: "home" });
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <VisitRecorder />
      {view.kind === "home" && tab === "map" && (
        <HomeView
          goSell={goSell}
          goFarm={goFarm}
          searchText={searchText}
          onSearchTextChange={setSearchText}
          focusFarmId={mapFocusFarmId}
          onFocusConsumed={() => setMapFocusFarmId(null)}
        />
      )}
      {view.kind === "home" && tab === "goods" && (
        <GoodsTabView goFarm={goFarm} onShowOnMap={(farmId) => { setSearchText(""); setMapFocusFarmId(farmId); setTab("map"); }} />
      )}
      {view.kind === "home" && tab === "farmdex" && (
        <FarmdexTabView onPick={(te) => { setSearchText(te); setTab("map"); }} />
      )}
      {view.kind === "home" && tab === "account" && (
        <AccountTabView goSell={goSell} goFarm={goFarm} goAdd={(farmId, farmName) => setView({ kind: "add", farmId, farmName })} />
      )}
      {view.kind === "home" && (
        <BottomNav active={tab} onChange={changeTab} />
      )}
      {view.kind === "sell" && (
        <main className="mx-auto max-w-2xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView({ kind: "home" })}
              aria-label={L("వెనక్కి వెళ్ళండి", "Go back")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
            >
              ←
            </button>
            <LangToggle />
          </div>
          <h1 className="font-display text-3xl font-extrabold text-[var(--text)]">
            {L("🌾 మీ పొలం పెట్టండి", "🌾 Post your farm")}
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {L(
              "పేరు, నంబర్, మీ పంట — అంతే. కొనేవారు మ్యాప్‌లో చూసి నేరుగా మీకు కాల్ చేస్తారు.",
              "Name, number, your crop — that's all. Buyers find you on the map and call you directly.",
            )}
          </p>
          <div className="mt-4">
            <FarmerForm
              onCancel={() => setView({ kind: "home" })}
              onDone={(farmId) => setView({ kind: "farm", farmId })}
            />
          </div>
        </main>
      )}
      {view.kind === "farm" && (
        <FarmDetailView
          farmId={view.farmId}
          goHome={() => setView({ kind: "home" })}
        />
      )}
      {view.kind === "add" && (
        <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView({ kind: "farm", farmId: view.farmId })}
              aria-label={L("పొలానికి వెనక్కి వెళ్ళండి", "Back to the farm")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
            >
              ←
            </button>
            <LangToggle />
          </div>
          <h1 className="font-display text-3xl font-extrabold text-[var(--text)]">
            {L("వస్తువు చేర్చండి", "Add an item")}
          </h1>
          <div className="mt-4">
            <AddListingForm
              farmId={view.farmId}
              farmName={view.farmName}
              onCancel={() => setView({ kind: "farm", farmId: view.farmId })}
              onDone={() => setView({ kind: "farm", farmId: view.farmId })}
            />
          </div>
        </main>
      )}
    </div>
  );
}
