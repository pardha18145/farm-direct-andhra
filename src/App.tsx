import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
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
UNIT_LABEL,
UNIT_PER,
formatDistance,
haversineKm,
postedLabel,
productEmoji,
timeAgoTe,
type Unit,
} from "./data";
import { StoryViewer, type FarmStory } from "./StoryViewer";
import { APP_CONFIG } from "./config";
import heroImg from "./assets/hero.webp";

type View =
  | { kind: "home" }
  | { kind: "sell" }
  | { kind: "farm"; farmId: string }
  | { kind: "add"; farmId: string; farmName: string };

type BottomTab = "search" | "goods" | "map" | "farmdex" | "account";

const POPULAR = [
  "టమాటా",
  "మామిడి",
  "అరటి",
  "ఉల్లిపాయ",
  "కొబ్బరి",
  "మిరపకాయ",
  "నిమ్మ",
  "బొప్పాయి",
  "పసుపు",
  "వేరుశెనగ",
];

/** Village/district text when the farmer typed it; GPS-only farms just say Andhra Pradesh. */
function locationLine(farm: Farm): string {
  const parts = [farm.village, farm.district].filter((s) => s.trim().length > 0);
  return parts.length > 0 ? parts.join(", ") : "ఆంధ్రప్రదేశ్";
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

function whatsappUrl(phone: string, productTe?: string | null, productEn?: string): string {
  const item = productTe ?? productEn;
  const text = item
    ? `నమస్కారం, మీ ${item} ${APP_CONFIG.appName} లో చూశాను. ఈరోజు ఉందా?`
    : `నమస్కారం, మీ పొలం ${APP_CONFIG.appName} లో చూశాను. ఈరోజు ఏమేమి ఉన్నాయి?`;
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
}

function AvailabilityBadge({ listing, today }: { listing: Listing; today: string }) {
  if (listing.soldOut)
    return (
      <span className="shrink-0 rounded-full bg-[#8c2b12] px-2.5 py-1 text-xs font-bold text-white">
        అయిపోయింది
      </span>
    );
  if (listing.availableToday)
    return (
      <span className="shrink-0 rounded-full bg-[#d9f6e2] px-2.5 py-1 text-xs font-bold text-[#0d6e2e] dark:bg-[#14532d] dark:text-[#bbf7d0]">
        ● ఈరోజు అందుబాటులో ఉంది
      </span>
    );
  void today;
  return (
    <span className="shrink-0 rounded-full bg-[var(--turmeric)] px-2.5 py-1 text-xs font-bold text-[#3a2a05]">
      కాల్ చేసి అడగండి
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
            alt={`${farm.farmerName} పొలంలో ${listing.productTe ?? listing.productEn}`}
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
              {UNIT_LABEL[listing.unit as Unit]}
            </span>
          </p>
          <h3 className="font-display mt-1.5 truncate text-lg font-bold leading-tight text-[var(--text)]">
            {farm.farmerName}
          </h3>
          <div className="mt-1.5">
            <AvailabilityBadge listing={listing} today={today} />
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-[var(--dim)]">
            <span aria-hidden>{productEmoji(listing.productEn)}</span>{" "}
            {listing.productTe ?? listing.productEn}
            {" • "}
            {distanceKm !== null
              ? formatDistance(distanceKm)
              : locationLine(farm)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <a
          href={`tel:+91${farm.phone}`}
          aria-label={`${farm.farmerName} కు కాల్ చేయండి`}
          className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-3 text-center text-base font-extrabold text-white shadow-md"
        >
          📞 కాల్ చేయి
        </a>
        <a
          href={whatsappUrl(farm.phone, listing.productTe, listing.productEn)}
          target="_blank"
          rel="noopener"
          aria-label={`${farm.farmerName} కు WhatsApp చేయండి`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-lg shadow-md"
        >
          💬
        </a>
        {dir && (
          <a
            href={dir}
            target="_blank"
            rel="noopener"
            aria-label={`${farm.farmerName} పొలానికి దారి`}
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
        aria-label={`${farm.farmerName} పొలంలో అన్నీ చూడండి`}
        className="mt-2 w-full text-right text-sm font-bold text-[var(--accent)]"
      >
        ఈ పొలంలో అన్నీ చూడండి →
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

  const farms = useMemo(() => {
    const seen = new Map<string, Farm>();
    for (const l of listings) if (!seen.has(l.farm.id)) seen.set(l.farm.id, l.farm);
    return [...seen.values()];
  }, [listings]);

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
      const first = farmListings[0];
      const cheapestListing = farmListings.reduce<Listing | null>(
        (m, l) => (m === null || l.priceInr < m.priceInr ? l : m),
        null,
      );
      const latestAt = farmListings.reduce(
        (m, l) => (l.createdAt > m ? l.createdAt : m),
        "",
      );
      const isFresh =
        freshestIsFresh && freshest !== null && freshest.farmId === f.id;
      return {
        label: `${f.farmerName}, ${locationLine(f)}`,
        locality: f.village || undefined,
        region: f.district || "Andhra Pradesh",
        lat: f.lat,
        lng: f.lng,
        photoUrl: f.farmPhotoUrl ?? first?.photoUrl ?? null,
        priceLabel: cheapestListing
          ? `₹${cheapestListing.priceInr.toLocaleString("en-IN")}/${UNIT_PER[cheapestListing.unit as Unit]}`
          : undefined,
        emoji: first ? productEmoji(first.productEn) : undefined,
        initial: (
          first?.productTe ??
          first?.productEn ??
          f.farmerName
        ).charAt(0),
        hot: farmListings.some((l) => l.availableToday && !l.soldOut),
        dim:
          farmListings.length > 0 &&
          farmListings.every((l) => l.soldOut),
        online: farmListings.some((l) => l.availableToday && !l.soldOut),
        fresh: isFresh,
        freshLabel:
          isFresh && latestAt ? `${timeAgoTe(latestAt)} పెట్టారు` : undefined,
      };
    });
  }, [farms, listings]);

  /** Farm "stories" for the top row + viewer: photo circles, freshest first. */
  const stories = useMemo<FarmStory[]>(
    () =>
      farms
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
            place: locationLine(f),
            hot: fl.some((l) => l.availableToday && !l.soldOut),
            allOut: fl.length > 0 && fl.every((l) => l.soldOut),
          };
        })
        .sort((a, b) => Number(b.hot) - Number(a.hot)),
    [farms, listings],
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
      setLocMsg("ఈ ఫోన్ స్థానం ఇవ్వలేదు.");
      return;
    }
    setLocMsg("మీ స్థానం కనుగొంటోంది…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuyerPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearMe(true);
        setLocMsg(null);
      },
      () => setLocMsg("స్థానం దొరకలేదు — తాజావి ముందు చూపిస్తున్నాం."),
      { timeout: 12000 },
    );
  };

  const searchBar = (
    <div className="flex items-center gap-2 rounded-full bg-[var(--glass)] py-2.5 pl-5 pr-2 shadow-[0_12px_32px_rgb(0_0_0/0.20)] ring-1 ring-white/50 backdrop-blur-xl">
      <span aria-hidden className="text-xl">🔎</span>
      <label htmlFor="produce-search" className="sr-only">
        పంట వెతకండి
      </label>
      <input
        maxLength={80}
        id="produce-search"
        type="search"
        placeholder="టమాటా, మామిడి, అరటి… వెతకండి"
        value={searchText}
        onChange={(e) => onSearchTextChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base font-semibold text-[var(--text)] outline-none placeholder:font-normal placeholder:text-[var(--dim)]"
      />
      {searchText && (
        <button
          type="button"
          aria-label="శోధన తుడిచేయండి"
          onClick={() => onSearchTextChange("")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-sm font-bold text-[var(--text)]"
        >
          ✕
        </button>
      )}
    </div>
  );

  const chipsRow = (
    <div
      className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 pt-2.5"
      aria-label="ఎక్కువగా వెతికేవి"
    >
      {POPULAR.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onSearchTextChange(p)}
          aria-label={`${p} వెతకండి`}
          aria-pressed={searchText === p}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold shadow-md ring-1 ring-black/5 backdrop-blur-md ${
            searchText === p
              ? "bg-[var(--turmeric)] text-[#3a2a05]"
              : "bg-[var(--glass)] text-[var(--text)]"
          }`}
        >
          {p}
        </button>
      ))}
    </div>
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

  const storiesRow = (
    <div
      className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 pt-1"
      aria-label="పొలాల కథలు"
    >
      {stories.map(({ farm: f, photo, hot, allOut }) => (
        <button
          key={f.id}
          type="button"
          onClick={() => setStoryFarmId(f.id)}
          aria-label={`${f.farmerName} పొలం కథ చూడండి`}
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
          />
        </div>
        {/* warm mango-season glow behind the stories + search, like the mockup's sunny top band */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-52 bg-gradient-to-b from-[#ffc531]/70 via-[#ffd94d]/25 to-transparent" />

        {/* Stories row + floating glass search pill */}
        <div className="absolute inset-x-0 top-0 z-20 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div className="mx-auto w-full max-w-3xl">
            {storiesRow}
            <div className="px-3 pt-1.5">{searchBar}</div>
          </div>
        </div>

        {/* Cream bottom sheet: header + snap carousel of big cards — extra bottom padding leaves room for the floating bottom nav */}
        <div className="sheet-up absolute inset-x-0 bottom-0 z-20">
          <div className="relative mx-auto w-full max-w-5xl rounded-t-[2rem] bg-[var(--bg)] px-3 pb-[108px] pt-2 shadow-[0_-14px_44px_rgb(0_0_0/0.28)]">
            <div
              aria-hidden
              className="mx-auto h-1.5 w-12 rounded-full bg-black/15 dark:bg-white/25"
            />
            <div className="mt-2 flex items-center justify-between gap-2 px-1">
              <h2 className="font-display truncate text-lg font-extrabold text-[var(--text)]">
                {search
                  ? `${search} అమ్మే పొలాలు`
                  : nearMe && buyerPos
                    ? "దగ్గరలో ఉన్న పొలాలు"
                    : "తాజా పొలాలు"}
              </h2>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-semibold text-[var(--dim)]">
                  {farms.length} పొలాలు
                </span>
                <button
                  type="button"
                  onClick={toggleNearMe}
                  aria-pressed={nearMe}
                  aria-label="నాకు దగ్గరగా ఉన్న పొలాలు చూపించండి"
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-lg shadow-md ring-1 ring-black/5 ${
                    nearMe
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  📍
                </button>
              </div>
            </div>
            {search && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-full bg-[var(--turmeric)]/25 py-1.5 pl-3.5 pr-1.5 ring-1 ring-[var(--turmeric)]/50">
                <p className="min-w-0 truncate text-sm font-bold text-[var(--text)]">
                  🗺️ “{search}” ఉన్న పొలాలే మ్యాప్‌లో ఉన్నాయి
                </p>
                <button
                  type="button"
                  onClick={() => onSearchTextChange("")}
                  aria-label="శోధన తుడిచి అన్ని పొలాలు చూడండి"
                  className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--text)] shadow-sm ring-1 ring-black/5"
                >
                  అన్నీ చూడండి ✕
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
              aria-label="పొలాల జాబితా"
            >
              {sortedListings.map((listing) =>
                cardFor(listing, "w-[84vw] max-w-[350px] shrink-0 snap-center"),
              )}
              <div aria-hidden className="w-14 shrink-0" />
            </div>
          </div>
        </div>

        {/* Sunny sell pill, floating just above the bottom nav, over the sheet's corner */}
        <button
          type="button"
          onClick={goSell}
          aria-label="మీ పంట అమ్మండి"
          className="absolute bottom-[104px] right-3 z-30 rounded-full bg-[var(--turmeric)] px-5 py-3 text-base font-extrabold text-[#3a2a05] shadow-[0_12px_28px_rgb(0_0_0/0.35)]"
        >
          + అమ్మండి
        </button>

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
            alt="ఆంధ్ర పొలాల చిత్రం — వరి పొలాలు, అరటి తోటలు, కొండల కింద ఊరి సంత"
            className="h-44 w-full object-cover sm:h-56"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4">
            <div className="mx-auto w-full max-w-5xl">
              <h1 className="font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl">
                నేరుగా రైతు దగ్గరే కొనండి
              </h1>
              <p className="mt-1 text-sm text-white/90">
                మధ్యవర్తి లేడు, కమిషన్ లేదు. పొలం ఎక్కడుందో చూడండి, రైతుకు కాల్
                చేయండి, నేరుగా కొనండి.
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
            📍 నాకు దగ్గరగా
          </button>
          {locMsg && <p className="mt-2 text-xs text-[var(--dim)]">{locMsg}</p>}
        </div>

        <div className="pb-8 pt-4">
          {query.isPending && (
            <p className="py-10 text-center text-[var(--dim)]">
              తాజా పంట వస్తోంది…
            </p>
          )}
          {query.error && (
            <div className="py-10 text-center">
              <p className="text-[var(--text)]">ఇప్పుడు లోడ్ కాలేదు.</p>
              <button
                type="button"
                onClick={() => query.refetch()}
                className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md"
              >
                మళ్ళీ ప్రయత్నించండి
              </button>
            </div>
          )}

          {isEmptyMarket && (
            <div className="py-8 text-center">
              <p className="text-5xl" aria-hidden>🌾</p>
              <p className="font-display mt-2 text-2xl font-extrabold text-[var(--text)]">
                ఇంకా ఏ రైతూ పెట్టలేదు
              </p>
              <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
                రైతులు తమ పంట పెట్టినప్పుడు ఇక్కడ మ్యాప్‌లో కనిపిస్తుంది. మీరు
                ఏదైనా పండిస్తున్నారా — కూరగాయలు, పళ్ళు, గుడ్లు, పాలు? మీరే
                మొదటి పొలం పెట్టండి. రెండు నిమిషాలు చాలు, ఖర్చు ఏమీ లేదు.
              </p>
              <button
                type="button"
                onClick={goSell}
                className="mt-5 rounded-full bg-[var(--turmeric)] px-7 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-[0_10px_24px_rgb(0_0_0/0.25)]"
              >
                🌾 మీ పంట అమ్మండి — పొలం పెట్టండి
              </button>
            </div>
          )}

          {!isEmptyMarket && !query.isPending && !query.error && listings.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-5xl" aria-hidden>🔍</p>
              <p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">
                {search ? `“${search}” కోసం ఏమీ దొరకలేదు` : "ఏమీ దొరకలేదు"}
              </p>
              <p className="mt-2 text-[var(--dim)]">
                ఇంగ్లీషు పేరుతో ప్రయత్నించండి — టమాటాకు{" "}
                <span lang="en">tomato</span> అని వెతకండి.
              </p>
              <button
                type="button"
                onClick={() => onSearchTextChange("")}
                className="mt-4 rounded-full bg-[var(--surface)] px-6 py-2.5 font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
              >
                శోధన తుడిచేయండి
              </button>
            </div>
          )}

          {listings.length > 0 && (
            <>
              <h2 className="font-display text-lg font-extrabold text-[var(--text)]">
                {farms.length} పొలాల నుండి {listings.length} వస్తువులు
                {nearMe && buyerPos ? " · దగ్గరవి ముందు" : " · తాజావి ముందు"}
              </h2>
              <div ref={listRef} className="mt-3 flex flex-col gap-3">
                {sortedListings.map((listing) => cardFor(listing, "w-full"))}
              </div>

              <div className="mt-8 rounded-[1.75rem] bg-[var(--accent)] p-5 text-center shadow-lg">
                <p className="font-display text-xl font-extrabold text-white">
                  మీరు రైతా?
                </p>
                <p className="mt-1 text-sm text-white/90">
                  మీ పొలం, ఈరోజు పంట పెట్టండి. కొనేవారు నేరుగా మీకే కాల్
                  చేస్తారు — ప్రతి రూపాయి మీదే.
                </p>
                <button
                  type="button"
                  onClick={goSell}
                  className="mt-3 rounded-full bg-white px-6 py-3 text-base font-extrabold text-[var(--accent)] shadow-md"
                >
                  🌾 మీ పొలం పెట్టండి — ఉచితం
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
        <p className="py-16 text-center text-[var(--dim)]">పొలం వస్తోంది…</p>
      )}
      {query.error && (
        <div className="px-4 py-16 text-center">
          <p className="text-[var(--text)]">ఈ పొలం లోడ్ కాలేదు.</p>
          <button
            type="button"
            onClick={() => query.refetch()}
            className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md"
          >
            మళ్ళీ ప్రయత్నించండి
          </button>
        </div>
      )}
      {!query.isPending && !query.error && !farm && (
        <div className="px-4 py-16 text-center">
          <button
            type="button"
            onClick={goHome}
            className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg shadow-md ring-1 ring-black/5"
            aria-label="అన్ని పొలాలకు వెనక్కి"
          >
            ←
          </button>
          <p className="text-[var(--dim)]">ఈ పొలం ఇప్పుడు లేదు.</p>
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
                  ? `${locationLine(farm)} లో ${farm.farmerName} పొలం`
                  : "ఆంధ్ర పొలాల చిత్రం"
              }
              className="h-60 w-full object-cover sm:h-72 sm:rounded-b-[2rem]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/25 sm:rounded-b-[2rem]" />
            <button
              type="button"
              onClick={goHome}
              aria-label="అన్ని పొలాలకు వెనక్కి"
              className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full bg-[var(--glass)] text-lg font-bold text-[var(--text)] shadow-lg backdrop-blur-md"
            >
              ←
            </button>
            <div className="absolute inset-x-0 bottom-0 p-4">
              <h1 className="font-display text-3xl font-extrabold text-white drop-shadow">
                {farm.farmerName}
              </h1>
              <p className="mt-0.5 font-semibold text-white/90">
                📍 {locationLine(farm)}
              </p>
            </div>
          </div>

          <div className="px-4">
            {/* Big round action buttons, Snapchat-profile style */}
            <div className="flex items-start justify-center gap-8 py-5">
              <a
                href={`tel:+91${farm.phone}`}
                aria-label={`${farm.farmerName} కు కాల్ చేయండి`}
                className="flex w-20 flex-col items-center gap-1.5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-2xl text-white shadow-[0_10px_24px_rgb(0_0_0/0.25)]">
                  📞
                </span>
                <span className="text-xs font-bold text-[var(--text)]">
                  కాల్ చేయండి
                </span>
              </a>
              <a
                href={whatsappUrl(farm.phone)}
                target="_blank"
                rel="noopener"
                aria-label={`${farm.farmerName} కు WhatsApp చేయండి`}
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
                  aria-label={`${farm.farmerName} పొలానికి దారి`}
                  className="flex w-20 flex-col items-center gap-1.5"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface)] text-2xl shadow-[0_10px_24px_rgb(0_0_0/0.25)] ring-1 ring-black/5">
                    🧭
                  </span>
                  <span className="text-xs font-bold text-[var(--text)]">
                    దారి
                  </span>
                </a>
              )}
            </div>
            <p className="-mt-1 text-center text-sm text-[var(--dim)]">
              మొబైల్ నంబర్: {farm.phone}
            </p>

            <h2 className="font-display mt-6 text-xl font-extrabold text-[var(--text)]">
              ఇప్పుడు అమ్ముతున్నవి ({listings.length})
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
                        alt={listing.productTe ?? listing.productEn}
                        className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-alt)]">
                        <span lang="te" className="font-display text-3xl font-bold text-[var(--accent)]">
                          {(listing.productTe ?? listing.productEn).charAt(0)}
                        </span>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-[var(--text)]">
                          {listing.productTe ? (
                            <>
                              <span lang="te">{listing.productTe}</span>
                              <span className="ml-1 text-sm font-semibold text-[var(--dim)]">
                                {listing.productEn}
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
                          {UNIT_LABEL[listing.unit as Unit]}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--dim)]">
                        {postedLabel(listing.createdAt, today)}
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
                        aria-label={`${listing.productTe ?? listing.productEn} ఈరోజు ఉందని పెట్టండి`}
                        className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-bold text-white"
                      >
                        ✓ ఈరోజు ఉంది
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
                        aria-label={`${listing.productTe ?? listing.productEn} అయిపోయిందని పెట్టండి`}
                        className="rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--text)]"
                      >
                        అయిపోయింది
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
                        aria-label={`${listing.productTe ?? listing.productEn} మళ్ళీ అమ్మకానికి పెట్టండి`}
                        className="rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--text)]"
                      >
                        మళ్ళీ అమ్మకానికి
                      </button>
                    )}
                    {confirmDeleteId === listing.id ? (
                      <button
                        type="button"
                        onClick={() => remove.mutate(listing.id)}
                        aria-label={`${listing.productTe ?? listing.productEn} తీసేయడం ఖాయం చేయండి`}
                        className="rounded-full bg-[#8c2b12] px-3.5 py-1.5 text-sm font-bold text-white"
                      >
                        ఖాయం — మళ్ళీ నొక్కండి
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(listing.id)}
                        aria-label={`${listing.productTe ?? listing.productEn} తీసేయండి`}
                        className="rounded-full px-3.5 py-1.5 text-sm font-bold text-[var(--terra)]"
                      >
                        తీసేయండి
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {listings.length === 0 && (
                <p className="text-[var(--dim)]">
                  ఇప్పుడు ఏమీ పెట్టలేదు — రైతుకు కాల్ చేసి తర్వాత ఏమి వస్తుందో
                  అడగండి.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => goAdd(farm.id, farm.farmerName)}
              className="mt-5 w-full rounded-full border-2 border-dashed border-[var(--border)] px-4 py-3.5 text-base font-bold text-[var(--accent)]"
            >
              + ఈ పొలానికి మరో వస్తువు చేర్చండి
            </button>
            <p className="mt-2 text-center text-xs text-[var(--dim)]">
              రైతులకు: ప్రతి వస్తువు కింద ఉన్న బటన్లతో “ఈరోజు ఉంది” /
              “అయిపోయింది” మార్చండి — కొనేవారు వచ్చే ముందు చూస్తారు.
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
  // The warm red-orange pill follows whichever tab is active — it is not
  // pinned to the centre map button.
  const pill = (isActive: boolean) =>
    isActive
      ? "bg-[#e64a1f] text-white shadow-[0_0_26px_rgb(230_74_31/0.75),inset_0_1px_0_rgb(255_255_255/0.35)] ring-2 ring-[#ff7a4d]/70"
      : "text-white/70";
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
        <span className={isActive ? "text-white" : "text-white/75"}>{icon}</span>
        <span className="whitespace-nowrap">{label}</span>
      </button>
    );
  };
  const mapActive = active === "map";
  return (
    <nav aria-label="ప్రధాన మెను" className="fixed inset-x-3 bottom-[max(0.7rem,env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[540px]">
      <div className="flex items-center gap-0.5 rounded-[2.2rem] bg-[#161513] px-1.5 py-1.5 shadow-[0_18px_44px_rgb(0_0_0/0.5)] ring-1 ring-white/15">
        {side("search", "వెతకండి", <SearchIcon />)}
        {side("goods", "పంటలు", <BasketIcon />)}
        <button
          type="button"
          onClick={() => onChange("map")}
          aria-label="మ్యాప్"
          aria-current={mapActive ? "page" : undefined}
          className={`mx-0.5 flex min-h-[62px] flex-[1.25] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-[12px] font-extrabold leading-none transition-all duration-200 ${pill(mapActive)}`}
        >
          <FarmPinIcon />
          <span className="whitespace-nowrap">మ్యాప్</span>
        </button>
        {side("farmdex", "పంటల జాబితా", <GridIcon />)}
        {side("account", "నా ఖాతా", <PersonIcon />)}
      </div>
    </nav>
  );
}

function TabShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-3xl px-4 pb-[118px] pt-[max(1rem,env(safe-area-inset-top))]">
      <h1 className="font-display text-[28px] font-extrabold leading-tight text-[var(--text)]">{title}</h1>
      {sub && <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{sub}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function SearchTabView({ searchText, onSearchTextChange, goFarm, goMap, onShowOnMap }: { searchText: string; onSearchTextChange: (value: string) => void; goFarm: (id: string) => void; goMap: () => void; onShowOnMap: (farmId: string) => void }) {
  const [search, setSearch] = useState(searchText.trim());
  useEffect(() => { const t = setTimeout(() => setSearch(searchText.trim()), 300); return () => clearTimeout(t); }, [searchText]);
  const query = useQuery({ queryKey: ["listings", { search }], queryFn: () => listListings({ search, limit: 100 }) });
  const listings = query.data?.listings ?? [];
  const farmCount = new Set(listings.map((l) => l.farm.id)).size;
  const today = query.data?.today ?? "";
  return (
    <TabShell title="వెతకండి" sub="పంట పేరు రాయండి — ఆ పంట అమ్మే పొలాలు కనిపిస్తాయి">
      <div className="flex items-center gap-2 rounded-full bg-[var(--surface)] py-2.5 pl-5 pr-2 shadow-md ring-1 ring-black/5">
        <span aria-hidden className="text-xl">🔎</span>
        <label htmlFor="tab-search-input" className="sr-only">పంట వెతకండి</label>
        <input maxLength={80} id="tab-search-input" type="search" autoFocus placeholder="టమాటా, మామిడి, అరటి… వెతకండి" value={searchText} onChange={(e) => onSearchTextChange(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base font-semibold text-[var(--text)] outline-none placeholder:font-normal placeholder:text-[var(--dim)]" />
        {searchText && (<button type="button" aria-label="శోధన తుడిచేయండి" onClick={() => onSearchTextChange("")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-sm font-bold text-[var(--text)]">✕</button>)}
      </div>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pt-3" aria-label="ఎక్కువగా వెతికేవి">
        {POPULAR.map((p) => (<button key={p} type="button" onClick={() => onSearchTextChange(p)} aria-label={`${p} వెతకండి`} aria-pressed={searchText === p} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold shadow-sm ring-1 ring-black/5 ${searchText === p ? "bg-[var(--turmeric)] text-[#3a2a05]" : "bg-[var(--surface)] text-[var(--text)]"}`}>{p}</button>))}
      </div>
      <button type="button" onClick={goMap} className="mt-3 w-full rounded-full bg-[var(--accent)] px-4 py-3 text-base font-extrabold text-white shadow-md">{listings.length > 0 ? `🗺️ ఈ ${farmCount} పొలాలను మ్యాప్‌లో చూడండి` : "🗺️ మ్యాప్‌లో చూడండి"}</button>
      <div className="mt-5">
        {query.isPending && <p className="py-8 text-center text-[var(--dim)]">వెతుకుతోంది…</p>}
        {query.error && (<div className="py-8 text-center"><p className="text-[var(--text)]">ఇప్పుడు లోడ్ కాలేదు.</p><button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md">మళ్ళీ ప్రయత్నించండి</button></div>)}
        {!query.isPending && !query.error && listings.length === 0 && (<div className="py-8 text-center"><p className="text-5xl" aria-hidden>🔍</p><p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">{search ? `“${search}” కోసం ఏమీ దొరకలేదు` : "ఏమీ దొరకలేదు"}</p><p className="mt-2 text-[var(--dim)]">వేరే పంట పేరుతో ప్రయత్నించండి.</p></div>)}
        {listings.length > 0 && (<><p className="text-sm font-bold text-[var(--dim)]">{listings.length} వస్తువులు దొరికాయి</p><div className="mt-3 flex flex-col gap-3">{listings.map((l) => (<ListingCard key={l.id} listing={l} today={today} selected={false} distanceKm={null} onSelectFarm={onShowOnMap} onOpenFarm={goFarm} className="w-full" />))}</div></>)}
      </div>
    </TabShell>
  );
}

function GoodsTabView({ goFarm, onShowOnMap }: { goFarm: (id: string) => void; onShowOnMap: (farmId: string) => void }) {
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 100 }) });
  const listings = query.data?.listings ?? [];
  const today = query.data?.today ?? "";
  return (
    <TabShell title="పంటలు" sub="అమ్మకానికి ఉన్నవన్నీ — ఈరోజువి ముందు">
      {query.isPending && <p className="py-8 text-center text-[var(--dim)]">పంటలు వస్తున్నాయి…</p>}
      {query.error && (<div className="py-8 text-center"><p className="text-[var(--text)]">ఇప్పుడు లోడ్ కాలేదు.</p><button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-white shadow-md">మళ్ళీ ప్రయత్నించండి</button></div>)}
      {!query.isPending && !query.error && listings.length === 0 && (<div className="py-8 text-center"><p className="text-5xl" aria-hidden>🌾</p><p className="font-display mt-2 text-xl font-extrabold text-[var(--text)]">ఇంకా ఏ పంటా పెట్టలేదు</p><p className="mt-2 text-[var(--dim)]">రైతులు పెట్టిన వెంటనే ఇక్కడ కనిపిస్తాయి.</p></div>)}
      {listings.length > 0 && (<><p className="text-sm font-bold text-[var(--dim)]">{listings.length} వస్తువులు · {new Set(listings.map((l) => l.farm.id)).size} పొలాలు</p><div className="mt-3 flex flex-col gap-3">{listings.map((l) => (<ListingCard key={l.id} listing={l} today={today} selected={false} distanceKm={null} onSelectFarm={onShowOnMap} onOpenFarm={goFarm} className="w-full" />))}</div></>)}
    </TabShell>
  );
}

function FarmdexTabView({ onPick }: { onPick: (productTe: string) => void }) {
  return (
    <TabShell title="పంటల జాబితా" sub="ఏ పంట కావాలో నొక్కండి — ఆ పంట అమ్మే పొలాలు చూపిస్తాం">
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {PRODUCTS.map((p) => (
          <button key={p.en} type="button" onClick={() => onPick(p.te)} aria-label={`${p.te} అమ్మే పొలాలు వెతకండి`} className="flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-[1.4rem] bg-[var(--surface)] p-3 text-center shadow-sm ring-1 ring-black/5">
            <span aria-hidden className="text-[34px] leading-none">{productEmoji(p.en)}</span>
            <span className="font-display text-[15px] font-extrabold leading-tight text-[var(--text)]">{p.te}</span>
            <span className="text-[11px] font-semibold leading-tight text-[var(--dim)]">{p.en}</span>
          </button>
        ))}
      </div>
    </TabShell>
  );
}

function AccountTabView({ goSell, goFarm, goAdd }: { goSell: () => void; goFarm: (id: string) => void; goAdd: (id: string, name: string) => void }) {
  const query = useQuery({ queryKey: ["listings", { search: "" }], queryFn: () => listListings({ search: "", limit: 100 }) });
  const farms = useMemo(() => { const seen = new Map<string, Farm>(); for (const l of query.data?.listings ?? []) if (!seen.has(l.farm.id)) seen.set(l.farm.id, l.farm); return [...seen.values()]; }, [query.data]);
  const countFor = (farmId: string) => (query.data?.listings ?? []).filter((l) => l.farm.id === farmId).length;
  return (
    <TabShell title="నా ఖాతా" sub="నా పొలాలు, నా వస్తువులు">
      <button type="button" onClick={goSell} aria-label="మీ పంట అమ్మండి — కొత్త పొలం పెట్టండి" className="w-full rounded-full bg-[var(--turmeric)] px-6 py-4 text-lg font-extrabold text-[#3a2a05] shadow-[0_12px_28px_rgb(0_0_0/0.22)]">+ అమ్మండి — మీ పొలం పెట్టండి</button>
      <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">ఉచితం · రెండు నిమిషాలు చాలు · కొనేవారు నేరుగా మీకే కాల్ చేస్తారు</p>
      <h2 className="font-display mt-6 text-lg font-extrabold text-[var(--text)]">నా పొలాలు</h2>
      {query.isPending && <p className="py-6 text-center text-[var(--dim)]">వస్తున్నాయి…</p>}
      {!query.isPending && farms.length === 0 && (<div className="mt-3 rounded-[1.5rem] bg-[var(--surface)] p-5 text-center shadow-sm ring-1 ring-black/5"><p className="text-4xl" aria-hidden>🌾</p><p className="font-display mt-2 font-extrabold text-[var(--text)]">ఇంకా మీ పొలం పెట్టలేదు</p><p className="mt-1 text-sm text-[var(--dim)]">పైన ఉన్న పసుపు బటన్ నొక్కి మీ మొదటి పొలం పెట్టండి.</p></div>)}
      <div className="mt-3 flex flex-col gap-3">
        {farms.map((f) => (
          <div key={f.id} className="rounded-[1.5rem] bg-[var(--surface)] p-3 shadow-sm ring-1 ring-black/5">
            <div className="flex items-center gap-3">
              {f.farmPhotoUrl ? (<img src={f.farmPhotoUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" loading="lazy" />) : (<span className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold text-white">{f.farmerName.charAt(0)}</span>)}
              <div className="min-w-0 flex-1"><p className="font-display truncate text-lg font-extrabold text-[var(--text)]">{f.farmerName}</p><p className="truncate text-sm font-semibold text-[var(--dim)]">📍 {locationLine(f)} · {countFor(f.id)} వస్తువులు</p><p className="text-sm text-[var(--dim)]">{f.phone}</p></div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => goFarm(f.id)} aria-label={`${f.farmerName} పొలం చూడండి`} className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white">పొలం చూడండి</button>
              <button type="button" onClick={() => goAdd(f.id, f.farmerName)} aria-label={`${f.farmerName} పొలానికి వస్తువు చేర్చండి`} className="flex-1 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-extrabold text-[var(--text)]">+ వస్తువు చేర్చండి</button>
            </div>
          </div>
        ))}
      </div>
    </TabShell>
  );
}

export function App() {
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
          <button
            type="button"
            onClick={() => setView({ kind: "home" })}
            aria-label="వెనక్కి వెళ్ళండి"
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
          >
            ←
          </button>
          <h1 className="font-display text-3xl font-extrabold text-[var(--text)]">
            🌾 మీ పొలం పెట్టండి
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            పేరు, నంబర్, మీ పంట — అంతే. కొనేవారు మ్యాప్‌లో చూసి నేరుగా మీకు
            కాల్ చేస్తారు.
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
          <button
            type="button"
            onClick={() => setView({ kind: "farm", farmId: view.farmId })}
            aria-label="పొలానికి వెనక్కి వెళ్ళండి"
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-lg font-bold text-[var(--text)] shadow-md ring-1 ring-black/5"
          >
            ←
          </button>
          <h1 className="font-display text-3xl font-extrabold text-[var(--text)]">
            వస్తువు చేర్చండి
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
