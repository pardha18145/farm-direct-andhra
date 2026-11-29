import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import { FIELDS } from "./fields";
import {
  listListings,
  getFarm,
  setAvailability,
  deleteListing,
  type Listing,
  type Farm,
} from "./supabaseApi";
import { mapsDirectionsUrl } from "./map_helpers.mjs";
import { FarmMap, type MapFarmPlace } from "./MapView";
import { FarmerForm, AddListingForm } from "./FarmerForm";
import {
PRODUCTS,
formatDistance,
haversineKm,
isMarketFarm,
MARKET_PRICE_DATE,
postedLabel,
productEmoji,
timeAgo,
unitLabel,
unitPer,
type Unit,
} from "./data";
import { useLang, LangToggle, type Lang } from "./i18n";
import { StoryViewer, type FarmStory } from "./StoryViewer";
import { APP_CONFIG } from "./config";
import heroImg from "./assets/hero.webp";

type View =
  | { kind: "home" }
  | { kind: "sell" }
  | { kind: "farm"; farmId: string }
  | { kind: "add"; farmId: string; farmName: string };

type BottomTab = "search" | "goods" | "map" | "farmdex" | "account";

// Input limits mirroring the (legacy) action schemas — in this static
// export they are plain attributes from ./fields (the artifact stamps
// the same values with its build-time macro); all data flows through
// the direct Supabase client in supabaseApi.ts, never through actions.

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
 * The tight crop-pill row shared by the map home and the Search tab:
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
      className="no-scrollbar -mx-3 flex gap-1 overflow-x-auto px-3 pb-1 pt-2.5"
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
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full py-1.5 pl-2.5 pr-3 text-[13px] font-bold shadow-[0_5px_14px_rgb(0_0_0/0.16)] ring-1 ${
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
    </div>
  );
}

/** Small green farm-sprout mark (app mark; also the search bar's avatar fallback). */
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
  return mapsDirectionsUrl({
    label: locationLine(farm),
    locality: farm.village || undefined,
    region: farm.district || "Andhra Pradesh",
    lat: farm.lat,
    lng: farm.lng,
  });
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
}: {
  listing: Listing;
  today: string;
  selected: boolean;
  distanceKm: number | null;
  onSelectFarm: (farmId: string) => void;
  onOpenFarm: (farmId: string) => void;
  className?: string;
}) {
  const { lang, L } = useLang();
  const farm = listing.farm;
  const dir = directionsUrl(farm);
  void today;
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
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <AvailabilityBadge listing={listing} today={today} />
            {isMarketFarm(farm) && (
              <span className="shrink-0 rounded-full bg-[#e8f5e9] px-2.5 py-1 text-xs font-bold text-[#14532d] ring-1 ring-[#14532d]/25">
                {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
              </span>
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
              {lang === "en"
                ? `Prices dated ${MARKET_PRICE_DATE.en}`
                : `ధరల తేదీ: ${MARKET_PRICE_DATE.te}`}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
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
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-lg shadow-md"
        >
          💬
        </a>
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
        className="mt-2 w-full text-right text-sm font-bold text-[var(--accent)]"
      >
        {L("ఈ పొలంలో అన్నీ చూడండి →", "See everything at this farm →")}
      </button>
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
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {market && (
              <span className="shrink-0 rounded-full bg-[#e8f5e9] px-2.5 py-1 text-xs font-bold text-[#14532d] ring-1 ring-[#14532d]/25">
                {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
              </span>
            )}
            <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold text-[var(--dim)] ring-1 ring-black/5">
              {L("ఇంకా ఏ వస్తువులూ పెట్టలేదు", "No listings yet")}
            </span>
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-[var(--dim)]">
            📍{" "}
            {distanceKm !== null
              ? formatDistance(distanceKm, lang)
              : locationLine(farm, lang)}
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-[var(--dim)]">
            📞 {farm.phone}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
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
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-lg shadow-md"
        >
          💬
        </a>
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
  /** Search text shared with the Search tab / crop catalogue, so a crop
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
  const [selectSignal, setSelectSignal] = useState<{
    index: number;
    nonce: number;
  } | null>(null);
  const [buyerPos, setBuyerPos] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [nearMe, setNearMe] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  // Bottom sheet: collapsed to a small peek by default (handle + header +
  // farm count only) so the map and pins stay visible; the user expands
  // it for the stories and farm cards and can always collapse it back.
  const [sheetExpanded, setSheetExpanded] = useState(false);
  // "Locate me" override: set only when the user taps the locate button.
  // The default view NEVER centres on the device location.
  const [userView, setUserView] = useState<{ lat: number; lng: number } | null>(
    null,
  );

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const query = useQuery({
    queryKey: ["listings", { search }],
    queryFn: () => listListings({ search, limit: 100 }),
  });

  const listings = useMemo(
    () => query.data?.listings ?? [],
    [query.data],
  );
  const today = query.data?.today ?? "";

  /** Farms that have at least one (matching) listing — drives stories. */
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
    return all && all.length > 0 ? all : listingFarms;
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
   * Default map framing. The map must open ON the places themselves —
   * never on the viewer's own device location. It frames the cluster
   * around the busiest place (the one with the most listings — MVP
   * Rythu Bazaar in the loaded data): every market within 30 km of it
   * fits on screen together at a city-level zoom, so all eight Vizag
   * bazaars (MVP, Gajuwaka, Narasimha Nagar, Gopalapatnam,
   * Kancharapalem, Seethammadhara, Pedda Waltair, Madhurawada) are
   * visible at once instead of the whole state shrinking them into
   * one blob because Tirupati and Guntur are also in the data.
   * Far-away places stay one zoom-out away, and a "locate me" tap
   * (userView) is the only thing that moves the view to the device
   * location, and only until the search changes. With no places to
   * frame, the view falls back to Visakhapatnam, Andhra Pradesh.
   */
  const mapView = useMemo(() => {
    if (userView) return { center: userView, zoom: 15 };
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
    const center = {
      lat: (minLat + maxLat) / 2,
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
  }, [farms, listings, userView]);

  // A new search reframes on the matching farms — drop any locate-me
  // override so the filtered pins are what the user sees.
  useEffect(() => {
    setUserView(null);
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
      const rep = farmListings[0];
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
          ? `₹${rep.priceInr.toLocaleString("en-IN")}/${unitPer(rep.unit as Unit, lang)}`
          : undefined,
        emoji: rep
          ? productEmoji(rep.productEn)
          : market
            ? "🏪"
            : undefined,
        initial: (
          rep?.productTe ??
          rep?.productEn ??
          f.farmerName
        ).charAt(0),
        hot: farmListings.some((l) => l.availableToday && !l.soldOut),
        dim:
          farmListings.length > 0 &&
          farmListings.every((l) => l.soldOut),
        online: farmListings.some((l) => l.availableToday && !l.soldOut),
        fresh: isFresh,
        freshLabel:
          isFresh && latestAt
            ? L(`${timeAgo(latestAt, lang)} పెట్టారు`, `Posted ${timeAgo(latestAt, lang)}`)
            : undefined,
      };
    });
  }, [farms, listings, lang, L]);

  /** Farm "stories" for the top row + viewer: photo circles, freshest first. */
  const stories = useMemo<FarmStory[]>(
    () =>
      listingFarms
        .map((f) => {
          const fl = listings.filter((l) => l.farm.id === f.id);
          const first = fl[0];
          return {
            farm: f,
            listings: fl,
            photo: f.farmPhotoUrl ?? first?.photoUrl ?? null,
            latestAt: fl.reduce(
              (m, l) => (l.createdAt > m ? l.createdAt : m),
              "",
            ),
            place: locationLine(f, lang),
            hot: fl.some((l) => l.availableToday && !l.soldOut),
            allOut: fl.length > 0 && fl.every((l) => l.soldOut),
          };
        })
        .sort((a, b) => Number(b.hot) - Number(a.hot)),
    [listingFarms, listings, lang],
  );

  const [storyFarmId, setStoryFarmId] = useState<string | null>(null);
  const [viewedStories, setViewedStories] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const markStoryViewed = useCallback((farmId: string) => {
    setViewedStories((prev) =>
      prev.has(farmId) ? prev : new Set(prev).add(farmId),
    );
  }, []);

  const sortedListings = useMemo(() => {
    if (!nearMe || !buyerPos) return listings;
    return [...listings].sort(
      (a, b) =>
        haversineKm(buyerPos, a.farm) - haversineKm(buyerPos, b.farm),
    );
  }, [listings, nearMe, buyerPos]);

  const isEmptyMarket = !query.isPending && !query.error && (query.data?.totalFarms ?? 0) === 0;
  /** Immersive map stage: full-screen map, floating chrome, bottom carousel. */
  const stage = places.length > 0 && !mapUnavailable;

  const scrollToFarm = (farmId: string) => {
    const el = listRef.current?.querySelector(
      `[data-farm-card="${farmId}"]`,
    );
    el?.scrollIntoView({
      block: stage ? "nearest" : "center",
      inline: "center",
      behavior: "smooth",
    });
  };

  const handleMapSelect = (index: number | null) => {
    if (index === null) {
      setSelectedFarmId(null);
      return;
    }
    const farm = farms[index];
    if (!farm) return;
    setSelectedFarmId(farm.id);
    // A pin tap should reveal that farm's card — open the sheet for it.
    setSheetExpanded(true);
    scrollToFarm(farm.id);
  };

  const handleCardSelect = (farmId: string) => {
    setSelectedFarmId(farmId);
    const index = farms.findIndex((f) => f.id === farmId);
    if (index >= 0) setSelectSignal({ index, nonce: Date.now() });
  };

  // Arriving from a list tab with a farm tapped: select that farm's pin
  // and scroll its card into view as soon as the farms have loaded.
  useEffect(() => {
    if (focusFarmId === null) return;
    const index = farms.findIndex((f) => f.id === focusFarmId);
    if (index < 0) return;
    setSelectedFarmId(focusFarmId);
    setSelectSignal({ index, nonce: Date.now() });
    setSheetExpanded(true);
    scrollToFarm(focusFarmId);
    onFocusConsumed();
    // scrollToFarm/onFocusConsumed are stable enough for this one-shot handoff.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFarmId, farms]);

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
   * to the farm framing.
   */
  const locateMe = () => {
    if (userView) {
      setUserView(null);
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocMsg(L("ఈ ఫోన్ స్థానం ఇవ్వలేదు.", "This phone didn't share a location."));
      setSheetExpanded(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setBuyerPos(here);
        setUserView(here);
        setLocMsg(null);
      },
      () => {
        setLocMsg(
          L(
            "స్థానం దొరకలేదు — పొలాలే చూపిస్తున్నాం.",
            "Couldn't find your location — showing the farms.",
          ),
        );
        setSheetExpanded(true);
      },
      { timeout: 12000 },
    );
  };

  // Bottom-sheet drag: a flick up expands, a flick down collapses, and a
  // plain tap on the handle/header toggles. Buttons inside the header
  // (marked data-sheet-btn) keep their own behaviour.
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
    if (!d.moved) setSheetExpanded((v) => !v);
    else if (dy < -30) setSheetExpanded(true);
    else if (dy > 30) setSheetExpanded(false);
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

  // Google-Maps-style top bar, in light colours: a white rounded bar with
  // a colourful pin icon, the search field, a mic, and a small round
  // profile photo (the freshest farm's real photo) on the right — with
  // the EN/TE toggle beside the bar.
  const profilePhoto = stories[0]?.photo ?? null;
  const searchBar = (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-white py-2 pl-4 pr-2 shadow-[0_14px_36px_rgb(0_0_0/0.25)] ring-1 ring-black/10">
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
          type="search"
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
        {profilePhoto ? (
          <img
            src={profilePhoto}
            alt=""
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[#ffc531]"
            loading="lazy"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8f5e9] ring-2 ring-[#ffc531]"
          >
            <SproutMark small />
          </span>
        )}
      </div>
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
      distanceKm={buyerPos ? haversineKm(buyerPos, listing.farm) : null}
      onSelectFarm={handleCardSelect}
      onOpenFarm={goFarm}
      className={className}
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
      distanceKm={buyerPos ? haversineKm(buyerPos, farm) : null}
      onSelectFarm={handleCardSelect}
      onOpenFarm={goFarm}
      className={className}
    />
  );

  const storiesRow = (
    <div
      className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 pt-1"
      aria-label={L("పొలాల కథలు", "Farm stories")}
    >
      {stories.map(({ farm: f, photo, hot, allOut }) => (
        <button
          key={f.id}
          type="button"
          onClick={() => setStoryFarmId(f.id)}
          aria-label={L(
            `${f.farmerName} పొలం కథ చూడండి`,
            `Watch ${f.farmerName}'s farm story`,
          )}
          className="flex w-[68px] shrink-0 flex-col items-center"
        >
          <span
            className={`story-ring block ${
              allOut || (viewedStories.has(f.id) && selectedFarmId !== f.id)
                ? "story-ring--off"
                : ""
            } ${selectedFarmId === f.id ? "story-ring--on" : ""}`}
          >
            <span className="block rounded-full bg-white p-[2.5px]">
              {photo ? (
                <img
                  src={photo}
                  alt=""
                  className={`h-14 w-14 rounded-full object-cover ${
                    allOut ? "opacity-70 grayscale" : ""
                  }`}
                  loading="lazy"
                />
              ) : (
                <span className="font-display flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold text-white">
                  {f.farmerName.charAt(0)}
                </span>
              )}
            </span>
          </span>
          <span className="mt-1 w-full truncate text-center text-[11px] font-bold text-[#2e2a20] [text-shadow:0_1px_0_rgb(255_255_255/0.65)]">
            {f.farmerName.split(" ")[0]}
            {hot && <span className="text-[var(--accent)]"> ●</span>}
          </span>
        </button>
      ))}
    </div>
  );

  /* ---------- Immersive map stage (Snapchat-Map style) ---------- */
  if (stage) {
    return (
      <div className="pastel-map relative h-[100dvh] overflow-hidden">
        <div className="absolute inset-0">
          <FarmMap
            places={places}
            selectSignal={selectSignal}
            onSelect={handleMapSelect}
            onUnavailableChange={setMapUnavailable}
            center={mapView.center}
            zoom={mapView.zoom}
          />
        </div>
        {/* Search-only top (Google-Maps-style, light): one white rounded
            search bar — colourful pin, mic, round farm profile photo —
            with the EN/TE toggle beside it, and the tight white crop
            pills below. No greeting, no headline, no story circles up
            here — the farm stories live in the bottom sheet. */}
        <div className="absolute inset-x-0 top-0 z-20 pt-[max(0.6rem,env(safe-area-inset-top))]">
          <div className="mx-auto w-full max-w-3xl px-3">
            {searchBar}
            {chipsRow}
          </div>
        </div>

        {/* Collapsible bottom sheet. Collapsed (the default) it is only a
            small peek — drag handle, "తాజా పొలాలు" header and farm count,
            ~90px visible above the floating bottom nav — so most of the
            map and both farm pins stay on screen. Tapping the
            handle/header or the chevron, or dragging up, expands it to
            the stories + farm cards (capped well below full screen);
            dragging down or tapping again collapses it back. It can
            never take over the whole screen. */}
        <div className="sheet-up absolute inset-x-0 bottom-0 z-20">
          {/* Locate-me + sell ride just above the sheet's top edge, so
              they follow it as it expands/collapses and never sit on top
              of the pins in the middle of the map. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-full z-30 flex items-end justify-between px-3 pb-3">
            <button
              type="button"
              onClick={locateMe}
              aria-pressed={userView !== null}
              aria-label={
                userView
                  ? L("పొలాల దగ్గరకు తిరిగి వెళ్ళండి", "Back to the farms")
                  : L("నా స్థానం చూపించండి", "Show my location")
              }
              className={`pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full text-xl shadow-[0_12px_28px_rgb(0_0_0/0.35)] ring-1 ring-black/10 ${
                userView
                  ? "bg-[var(--accent)] text-white"
                  : "bg-white text-[#14532d]"
              }`}
            >
              🎯
            </button>
            <button
              type="button"
              onClick={goSell}
              aria-label={L("మీ పంట అమ్మండి", "Sell your produce")}
              className="pointer-events-auto rounded-full bg-[var(--turmeric)] px-5 py-3 text-base font-extrabold text-[#3a2a05] shadow-[0_12px_28px_rgb(0_0_0/0.35)]"
            >
              {L("+ అమ్మండి", "+ Sell")}
            </button>
          </div>
          <div className="relative mx-auto w-full max-w-5xl rounded-t-[2rem] bg-[#faf6ea] px-3 pb-[100px] pt-2 shadow-[0_-14px_44px_rgb(0_0_0/0.28)]">
            <div
              onPointerDown={onSheetPointerDown}
              onPointerMove={onSheetPointerMove}
              onPointerUp={onSheetPointerUp}
              className="cursor-pointer touch-none select-none pb-1 pt-0.5"
            >
              <div
                aria-hidden
                className="mx-auto h-1.5 w-12 rounded-full bg-black/15"
              />
              <div className="mt-2 flex items-center justify-between gap-2 px-1">
              <h2 className="font-display truncate text-lg font-extrabold text-[var(--text)]">
                {search
                  ? L(`${search} అమ్మే పొలాలు`, `Farms selling ${search}`)
                  : nearMe && buyerPos
                    ? L("దగ్గరలో ఉన్న పొలాలు", "Farms near you")
                    : farms.length > 0 &&
                        farms.every(isMarketFarm)
                      ? L("రైతు బజార్లు", "Rythu Bazaars")
                      : L("తాజా పొలాలు", "Fresh farms")}
              </h2>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-semibold text-[var(--dim)]">
                  {placesCountLabel(farms)}
                </span>
                <button
                  type="button"
                  data-sheet-btn
                  onClick={toggleNearMe}
                  aria-pressed={nearMe}
                  aria-label={L(
                    "నాకు దగ్గరగా ఉన్న పొలాలు చూపించండి",
                    "Show farms near me",
                  )}
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-lg shadow-md ring-1 ring-black/5 ${
                    nearMe
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  📍
                </button>
                <button
                  type="button"
                  data-sheet-btn
                  onClick={() => setSheetExpanded((v) => !v)}
                  aria-expanded={sheetExpanded}
                  aria-label={
                    sheetExpanded
                      ? L("జాబితాను కుదించండి — మ్యాప్ చూడండి", "Collapse the list — see the map")
                      : L("జాబితాను విస్తరించండి", "Expand the list")
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] text-base shadow-md ring-1 ring-black/5"
                >
                  <span
                    aria-hidden
                    className={`inline-block transition-transform duration-300 ${sheetExpanded ? "rotate-180" : ""}`}
                  >
                    ⌃
                  </span>
                </button>
              </div>
              </div>
            </div>
            {/* Stories + cards live behind the peek: rendered only in the
                expanded area, which animates open and is capped so the
                sheet never covers the whole screen. */}
            <div
              className={`grid transition-all duration-300 ${
                sheetExpanded
                  ? "visible grid-rows-[1fr] opacity-100"
                  : "invisible grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="max-h-[62dvh] min-h-0 overflow-y-auto overflow-x-hidden">
            {/* Farm stories moved out of the top: circles sit in the sheet,
                above the cards, and still open the full story viewer. */}
            <div className="-mx-3 mt-1">{storiesRow}</div>
            {search && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-full bg-[var(--turmeric)]/25 py-1.5 pl-3.5 pr-1.5 ring-1 ring-[var(--turmeric)]/50">
                <p className="min-w-0 truncate text-sm font-bold text-[var(--text)]">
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
                  className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--text)] shadow-sm ring-1 ring-black/5"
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
            <div
              ref={listRef}
              className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[7vw] pb-1 pt-2.5 sm:px-[10vw]"
              aria-label={L("పొలాల జాబితా", "Farm list")}
            >
              {/* One card group per PLACE, in pin order: a place with
                  listings shows its listing cards; a place without
                  shows its own PlaceCard. Every pin therefore scrolls
                  to a card that belongs to that exact place. */}
              {farms.map((f) => {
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
              </div>
            </div>
          </div>
        </div>

        {/* Full-screen farm story viewer (Snapchat-style) */}
        {storyFarmId !== null && (
          <StoryViewer
            stories={stories}
            startFarmId={storyFarmId}
            onClose={() => setStoryFarmId(null)}
            onOpenFarm={(id) => {
              setStoryFarmId(null);
              goFarm(id);
            }}
            onViewed={markStoryViewed}
          />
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
  goAdd,
}: {
  farmId: string;
  goHome: () => void;
  goAdd: (farmId: string, farmName: string) => void;
}) {
  const { lang, L } = useLang();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["farm", farmId],
    queryFn: () => getFarm({ farmId }),
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const availability = useMutation({
    mutationFn: async (args: {
      listingId: string;
      state: "available_today" | "sold_out" | "reopen";
    }) => setAvailability(args),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["farm", farmId] });
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    },
  });
  const remove = useMutation({
    mutationFn: async (listingId: string) => deleteListing({ listingId }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["farm", farmId] });
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    },
  });

  const farm = query.data?.farm ?? null;
  const listings = query.data?.listings ?? [];
  const today = query.data?.today ?? "";
  const dir = farm ? directionsUrl(farm) : null;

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
              </h1>
              <p className="mt-0.5 font-semibold text-white/90">
                📍 {locationLine(farm, lang)}
              </p>
              {isMarketFarm(farm) && (
                <span className="mt-2 inline-block rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#14532d] shadow">
                  {L("🏪 రైతు బజార్ • మార్కెట్", "🏪 Rythu Bazaar • Market")}
                </span>
              )}
            </div>
          </div>

          <div className="px-4">
            {/* Big round action buttons, Snapchat-profile style */}
            <div className="flex items-start justify-center gap-8 py-5">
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
              <a
                href={whatsappUrl(farm.phone, lang)}
                target="_blank"
                rel="noopener"
                aria-label={L(`${farm.farmerName} కు WhatsApp చేయండి`, `WhatsApp ${farm.farmerName}`)}
                className="flex w-20 flex-col items-center gap-1.5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-2xl shadow-[0_10px_24px_rgb(0_0_0/0.25)]">
                  💬
                </span>
                <span className="text-xs font-bold text-[var(--text)]">
                  WhatsApp
                </span>
              </a>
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
            </div>
            <p className="-mt-1 text-center text-sm text-[var(--dim)]">
              {L("మొబైల్ నంబర్:", "Mobile number:")} {farm.phone}
            </p>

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
                        {isMarketFarm(farm)
                          ? lang === "en"
                            ? `Prices dated ${MARKET_PRICE_DATE.en}`
                            : `ధరల తేదీ: ${MARKET_PRICE_DATE.te}`
                          : postedLabel(listing.createdAt, today, lang)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                    {!listing.soldOut && !listing.availableToday && (
                      <button
                        type="button"
                        onClick={() =>
                          availability.mutate({
                            listingId: listing.id,
                            state: "available_today",
                          })
                        }
                        aria-label={L(
                          `${productName(listing, lang)} ఈరోజు ఉందని పెట్టండి`,
                          `Mark ${listing.productEn} as available today`,
                        )}
                        className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-bold text-white"
                      >
                        {L("✓ ఈరోజు ఉంది", "✓ Available today")}
                      </button>
                    )}
                    {!listing.soldOut ? (
                      <button
                        type="button"
                        onClick={() =>
                          availability.mutate({
                            listingId: listing.id,
                            state: "sold_out",
                          })
                        }
                        aria-label={L(
                          `${productName(listing, lang)} అయిపోయిందని పెట్టండి`,
                          `Mark ${listing.productEn} as sold out`,
                        )}
                        className="rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--text)]"
                      >
                        {L("అయిపోయింది", "Sold out")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          availability.mutate({
                            listingId: listing.id,
                            state: "reopen",
                          })
                        }
                        aria-label={L(
                          `${productName(listing, lang)} మళ్ళీ అమ్మకానికి పెట్టండి`,
                          `Put ${listing.productEn} back on sale`,
                        )}
                        className="rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--text)]"
                      >
                        {L("మళ్ళీ అమ్మకానికి", "Back on sale")}
                      </button>
                    )}
                    {confirmDeleteId === listing.id ? (
                      <button
                        type="button"
                        onClick={() => remove.mutate(listing.id)}
                        aria-label={L(
                          `${productName(listing, lang)} తీసేయడం ఖాయం చేయండి`,
                          `Confirm removing ${listing.productEn}`,
                        )}
                        className="rounded-full bg-[#8c2b12] px-3.5 py-1.5 text-sm font-bold text-white"
                      >
                        {L("ఖాయం — మళ్ళీ నొక్కండి", "Sure — tap again")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(listing.id)}
                        aria-label={L(
                          `${productName(listing, lang)} తీసేయండి`,
                          `Remove ${listing.productEn}`,
                        )}
                        className="rounded-full px-3.5 py-1.5 text-sm font-bold text-[var(--terra)]"
                      >
                        {L("తీసేయండి", "Remove")}
                      </button>
                    )}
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
                      ? L(
                          "ఈ రైతు బజార్ ధరలు ఇంకా పెట్టలేదు — పైన ఉన్న నంబర్‌కు కాల్ చేసి ఈరోజు ధరలు అడగండి.",
                          "This Rythu Bazaar hasn't posted its prices yet — call the number above to ask about today's prices.",
                        )
                      : L(
                          "ఇప్పుడు ఏమీ పెట్టలేదు — రైతుకు కాల్ చేసి తర్వాత ఏమి వస్తుందో అడగండి.",
                          "Nothing posted right now — call the farmer and ask what's coming next.",
                        )}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => goAdd(farm.id, farm.farmerName)}
              className="mt-5 w-full rounded-full border-2 border-dashed border-[var(--border)] px-4 py-3.5 text-base font-bold text-[var(--accent)]"
            >
              {L("+ ఈ పొలానికి మరో వస్తువు చేర్చండి", "+ Add another item to this farm")}
            </button>
            <p className="mt-2 text-center text-xs text-[var(--dim)]">
              {L(
                "రైతులకు: ప్రతి వస్తువు కింద ఉన్న బటన్లతో “ఈరోజు ఉంది” / “అయిపోయింది” మార్చండి — కొనేవారు వచ్చే ముందు చూస్తారు.",
                "Farmers: use the buttons under each item to switch “Available today” / “Sold out” — buyers check before they come.",
              )}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Floating bottom navigation (black pill, Telugu only) ---------- */

function SearchIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></svg>
  );
}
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
  const { L } = useLang();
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
        {side("search", L("వెతకండి", "Search"), <SearchIcon />)}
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

function SearchTabView({ searchText, onSearchTextChange, goFarm, goMap, onShowOnMap }: { searchText: string; onSearchTextChange: (value: string) => void; goFarm: (id: string) => void; goMap: () => void; onShowOnMap: (farmId: string) => void }) {
  const { L } = useLang();
  const [search, setSearch] = useState(searchText.trim());
  useEffect(() => { const t = setTimeout(() => setSearch(searchText.trim()), 300); return () => clearTimeout(t); }, [searchText]);
  const query = useQuery({ queryKey: ["listings", { search }], queryFn: () => listListings({ search, limit: 100 }) });
  const listings = query.data?.listings ?? [];
  const farmCount = new Set(listings.map((l) => l.farm.id)).size;
  const today = query.data?.today ?? "";
  return (
    <TabShell title={L("వెతకండి", "Search")} sub={L("పంట పేరు రాయండి — ఆ పంట అమ్మే పొలాలు కనిపిస్తాయి", "Type a crop name — farms selling it will show up")}>
      <div className="flex items-center gap-2 rounded-full bg-[var(--surface)] py-2.5 pl-5 pr-2 shadow-md ring-1 ring-black/5">
        <span aria-hidden className="text-xl">🔎</span>
        <label htmlFor="tab-search-input" className="sr-only">{L("పంట వెతకండి", "Search for a crop")}</label>
        <input {...FIELDS.listListings.search} id="tab-search-input" type="search" autoFocus placeholder={L("టమాటా, మామిడి, అరటి… వెతకండి", "Tomato, mango, banana… search")} value={searchText} onChange={(e) => onSearchTextChange(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base font-semibold text-[var(--text)] outline-none placeholder:font-normal placeholder:text-[var(--dim)]" />
        {searchText && (<button type="button" aria-label={L("శోధన తుడిచేయండి", "Clear search")} onClick={() => onSearchTextChange("")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-sm font-bold text-[var(--text)]">✕</button>)}
      </div>
      <PillsRow searchText={searchText} onSearchTextChange={onSearchTextChange} />
      <button type="button" onClick={goMap} className="mt-3 w-full rounded-full bg-[var(--accent)] px-4 py-3 text-base font-extrabold text-white shadow-md">{listings.length > 0 ? L(`🗺️ ఈ ${farmCount} పొలాలను మ్యాప్‌లో చూడండి`, `🗺️ See these ${farmCount} farms on the map`) : L("🗺️ మ్యాప్‌లో చూడండి", "🗺️ See on the map")}</button>
      <div className="mt-5">
        {query.isPending && <p className="py-8 text-center text-[var(--dim)]">{L("వెతుకుతోంది…", "Searching…")}</p>}
        {query.error && (<div className="py-8 text-center"><p className="text-[var(--text)]">{L("ఇప్పుడు లోడ్ కాలేదు.", "Couldn't load just now.")}</p><button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md">{L("మళ్ళీ ప్రయత్నించండి", "Try again")}</button></div>)}
        {!query.isPending && !query.error && listings.length === 0 && (<div className="py-8 text-center"><p className="text-5xl" aria-hidden>🔍</p><p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">{search ? L(`“${search}” కోసం ఏమీ దొరకలేదు`, `Nothing found for “${search}”`) : L("ఏమీ దొరకలేదు", "Nothing found")}</p><p className="mt-2 text-[var(--dim)]">{L("వేరే పంట పేరుతో ప్రయత్నించండి.", "Try another crop name.")}</p></div>)}
        {listings.length > 0 && (<><p className="text-sm font-bold text-[var(--dim)]">{L(`${listings.length} వస్తువులు దొరికాయి`, `${listings.length} items found`)}</p><div className="mt-3 flex flex-col gap-3">{listings.map((l) => (<ListingCard key={l.id} listing={l} today={today} selected={false} distanceKm={null} onSelectFarm={onShowOnMap} onOpenFarm={goFarm} className="w-full" />))}</div></>)}
      </div>
    </TabShell>
  );
}

function GoodsTabView({ goFarm, onShowOnMap }: { goFarm: (id: string) => void; onShowOnMap: (farmId: string) => void }) {
  const { L } = useLang();
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 100 }) });
  const listings = query.data?.listings ?? [];
  const today = query.data?.today ?? "";
  return (
    <TabShell title={L("పంటలు", "Crops")} sub={L("అమ్మకానికి ఉన్నవన్నీ — ఈరోజువి ముందు", "Everything on sale — today's first")}>
      {query.isPending && <p className="py-8 text-center text-[var(--dim)]">{L("పంటలు వస్తున్నాయి…", "Loading crops…")}</p>}
      {query.error && (<div className="py-8 text-center"><p className="text-[var(--text)]">{L("ఇప్పుడు లోడ్ కాలేదు.", "Couldn't load just now.")}</p><button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md">{L("మళ్ళీ ప్రయత్నించండి", "Try again")}</button></div>)}
      {!query.isPending && !query.error && listings.length === 0 && (<div className="py-8 text-center"><p className="text-5xl" aria-hidden>🌾</p><p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">{L("ఇంకా ఏ పంటా పెట్టలేదు", "No crops posted yet")}</p><p className="mt-2 text-[var(--dim)]">{L("రైతులు పెట్టిన వెంటనే ఇక్కడ కనిపిస్తాయి.", "They'll appear here as soon as farmers post.")}</p></div>)}
      {listings.length > 0 && (<><p className="text-sm font-bold text-[var(--dim)]">{L(`${listings.length} వస్తువులు · ${new Set(listings.map((l) => l.farm.id)).size} పొలాలు`, `${listings.length} items · ${new Set(listings.map((l) => l.farm.id)).size} farms`)}</p><div className="mt-3 flex flex-col gap-3">{listings.map((l) => (<ListingCard key={l.id} listing={l} today={today} selected={false} distanceKm={null} onSelectFarm={onShowOnMap} onOpenFarm={goFarm} className="w-full" />))}</div></>)}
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
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 100 }) });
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
              <div className="min-w-0 flex-1"><p className="font-display truncate text-lg font-extrabold text-[var(--text)]">{f.farmerName}</p><p className="truncate text-sm font-semibold text-[var(--dim)]">📍 {locationLine(f, lang)} · {L(`${countFor(f.id)} వస్తువులు`, `${countFor(f.id)} items`)}</p><p className="text-sm text-[var(--dim)]">{f.phone}</p></div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => goFarm(f.id)} aria-label={L(`${f.farmerName} పొలం చూడండి`, `View ${f.farmerName}'s farm`)} className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white">{L("పొలం చూడండి", "View farm")}</button>
              <button type="button" onClick={() => goAdd(f.id, f.farmerName)} aria-label={L(`${f.farmerName} పొలానికి వస్తువు చేర్చండి`, `Add an item to ${f.farmerName}'s farm`)} className="flex-1 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-extrabold text-[var(--text)]">{L("+ వస్తువు చేర్చండి", "+ Add item")}</button>
            </div>
          </div>
        ))}
      </div>
    </TabShell>
  );
}

export function App() {
  const { L } = useLang();
  const [view, setView] = useState<View>({ kind: "home" });
  const [tab, setTab] = useState<BottomTab>("map");
  // One search text shared by the Search tab, the crop catalogue and the
  // map: a crop picked in the list opens the map filtered to the same
  // farms, instead of the map starting over with every farm.
  const [searchText, setSearchText] = useState("");
  const [mapFocusFarmId, setMapFocusFarmId] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, tab]);

  const goFarm = (farmId: string) => setView({ kind: "farm", farmId });
  const goSell = () => setView({ kind: "sell" });
  const changeTab = (next: BottomTab) => { setTab(next); setView({ kind: "home" }); };

  return (
    <div className="min-h-screen bg-[var(--bg)]">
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
      {view.kind === "home" && tab === "search" && (
        <SearchTabView searchText={searchText} onSearchTextChange={setSearchText} goFarm={goFarm} goMap={() => setTab("map")} onShowOnMap={(farmId) => { setMapFocusFarmId(farmId); setTab("map"); }} />
      )}
      {view.kind === "home" && tab === "goods" && (
        <GoodsTabView goFarm={goFarm} onShowOnMap={(farmId) => { setSearchText(""); setMapFocusFarmId(farmId); setTab("map"); }} />
      )}
      {view.kind === "home" && tab === "farmdex" && (
        <FarmdexTabView onPick={(te) => { setSearchText(te); setTab("search"); }} />
      )}
      {view.kind === "home" && tab === "account" && (
        <AccountTabView goSell={goSell} goFarm={goFarm} goAdd={(farmId, farmName) => setView({ kind: "add", farmId, farmName })} />
      )}
      {view.kind === "home" && (
        <BottomNav active={tab} onChange={changeTab} />
      )}
      {view.kind === "sell" && (
        <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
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
          goAdd={(farmId, farmName) => setView({ kind: "add", farmId, farmName })}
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
