import { useEffect, useRef, useState } from "react";
import { mountMap } from "./map_helpers.mjs";
import { useLang } from "./i18n";

export interface PlaceRef {
  label: string;
  venue?: string;
  address?: string;
  locality?: string;
  region?: string;
  country?: string;
  lat?: number;
  lng?: number;
  source?: string;
}

export interface MapFarmPlace extends PlaceRef {
  lat: number;
  lng: number;
  /** Farm/produce photo shown as the pin's round face (Snapchat-style). */
  photoUrl?: string | null;
  /** Short price label in the pill under the pin face, e.g. "₹120". */
  priceLabel?: string;
  /** Crop emoji badge overlapping the pin face, e.g. "🥭". */
  emoji?: string;
  /** Fallback letter when the farm has no photo yet. */
  initial?: string;
  /** True when something at this farm is confirmed available today. */
  hot?: boolean;
  /** True when everything at this farm is sold out (pin face greys out). */
  dim?: boolean;
  /** True when the place has NO listings at all — muted sand face and
   *  no price pill, so an empty market never looks like one with prices. */
  empty?: boolean;
  /** True when the farmer has something available today — green "online" dot on the pin face. */
  online?: boolean;
  /** True for the freshest farm (posted within the last day) — pin pulses with a sunny glow ring. */
  fresh?: boolean;
  /** "Posted … ago" label shown under the fresh pin, in the current interface language. */
  freshLabel?: string;
  /** True for the viewer's own device location — renders as a blue dot, not a farm pin. */
  userDot?: boolean;
}

interface MapHandle {
  selectPlace: (index: number | null) => void;
  remove?: () => void;
  /** The bundled map control's real teardown (unmounts its root). */
  destroy?: () => void;
}

interface Props {
  places: MapFarmPlace[];
  /** Increment nonce to force the map to select this index (card click). */
  selectSignal: { index: number; nonce: number } | null;
  onSelect: (index: number | null) => void;
  /** Reports when the map control cannot run, so surrounding copy can adapt. */
  onUnavailableChange?: (unavailable: boolean) => void;
  /**
   * Explicit initial view. When a centre is passed the map control uses
   * it as-is (it only auto-fits the places when NO centre is given), so
   * the caller owns the framing: HomeView centres on the farms
   * themselves — never on the viewer's device location — or on Andhra
   * Pradesh when there is nothing to frame yet.
   */
  center?: { lat: number; lng: number };
  zoom?: number;
  /** Overrides for the two no-map fallback messages (e.g. the location
   * editor in the farmer form needs its own wording). */
  emptyText?: string;
  failedText?: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Interactive Meta map with Snapchat-style photo pins, one per farm.
 * Falls back to a plain notice (the farm list beside it carries the same
 * information) when the map control cannot run.
 */
export function FarmMap({ places, selectSignal, onSelect, onUnavailableChange, center, zoom, emptyText, failedText }: Props) {
  const { L } = useLang();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MapHandle | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [failed, setFailed] = useState(false);
  // Bumped every time the map (re)mounts. A centre/zoom change — e.g.
  // a price-board "See on map" tap flying to a far-away market —
  // remounts the map control, which forgets the pin selection; the
  // select effect below depends on this nonce so the current
  // selection is re-applied to the fresh handle after every remount.
  const [mountNonce, setMountNonce] = useState(0);

  useEffect(() => {
    onUnavailableChange?.(failed);
  }, [failed, onUnavailableChange]);

  // Identity + coordinates + order + EVERYTHING the pin HTML renders:
  // any change remounts the map, so the index a pin click reports
  // always resolves against the exact places array that was mounted (a
  // pin can never land on another place) — and a language switch
  // remounts too, because the price pill ("₹32/కిలో" → "₹32/kg"), the
  // posted-time pill and the pin initial are baked into the marker
  // HTML at mount time. Keying only on label@coords left those strings
  // stuck in the previous language after an EN/TE toggle.
  const placesKey = places
    .map(
      (p) =>
        `${p.label}@${p.lat},${p.lng}#${p.photoUrl ?? ""}#${p.priceLabel ?? ""}#${p.emoji ?? ""}#${p.initial ?? ""}#${p.hot ? 1 : 0}${p.dim ? 1 : 0}${p.empty ? 1 : 0}${p.online ? 1 : 0}${p.fresh ? 1 : 0}#${p.freshLabel ?? ""}#${p.userDot ? 1 : 0}`,
    )
    .join("|");
  const centerLat = center?.lat;
  const centerLng = center?.lng;

  useEffect(() => {
    setFailed(false);
    if (!containerRef.current || places.length === 0) return;
    containerRef.current.innerHTML = "";
    const handle = mountMap(
      containerRef.current,
      {
        places,
        baseStyle: "light",
        ...(centerLat !== undefined && centerLng !== undefined
          ? { center: { lat: centerLat, lng: centerLng }, zoom: zoom ?? 13 }
          : {}),
        marker: (place: PlaceRef, _index: number, selected: boolean) => {
          const p = place as MapFarmPlace;
          if (p.userDot) {
            // The viewer's own position: the familiar blue dot with a
            // soft halo, never a farm pin.
            return `<div class="udot" aria-hidden="true"><span class="udot-halo"></span><span class="udot-core"></span></div>`;
          }
          const face = p.photoUrl
            ? `<img src="${escapeHtml(p.photoUrl)}" alt="" />`
            : `<span>${escapeHtml(p.initial ?? "🌾")}</span>`;
          const price = p.priceLabel
            ? `<div class="fpin-price">${escapeHtml(p.priceLabel)}</div>`
            : "";
          const badge = p.emoji
            ? `<div class="fpin-badge" aria-hidden="true">${escapeHtml(p.emoji)}</div>`
            : "";
          const dot =
            p.online && !p.dim
              ? `<div class="fpin-dot" aria-hidden="true"></div>`
              : "";
          const pulse = p.fresh
            ? `<span class="fpin-pulse" aria-hidden="true"></span>`
            : "";
          const fresh =
            p.fresh && p.freshLabel
              ? `<div class="fpin-fresh">⏱ ${escapeHtml(p.freshLabel)}</div>`
              : "";
          return `<div class="fpin${selected ? " fpin--on" : ""}${p.dim ? " fpin--dim" : ""}${p.empty ? " fpin--empty" : ""}"><div class="fpin-face">${pulse}<div class="fpin-img">${face}</div>${badge}${dot}</div>${price}${fresh}</div>`;
        },
        onSelectPlace: (index: number | null) => onSelectRef.current(index),
      },
      () => setFailed(true),
    ) as MapHandle | null;
    handleRef.current = handle;
    setMountNonce((n) => n + 1);
    return () => {
      try {
        handle?.remove?.();
        handle?.destroy?.();
      } catch {
        /* control already gone */
      }
      handleRef.current = null;
    };
    // placesKey captures the coordinate set; places identity changes every render.
    // centerLat/centerLng/zoom reframe (and remount) when the caller moves
    // the view — e.g. "locate me" or back to the farms.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey, centerLat, centerLng, zoom]);

  useEffect(() => {
    if (selectSignal) {
      try {
        handleRef.current?.selectPlace(selectSignal.index);
      } catch {
        /* map not mounted */
      }
    }
    // mountNonce: re-apply the selection after a remount (a centre /
    // zoom change rebuilds the map control and drops its selection).
  }, [selectSignal, mountNonce]);

  if (places.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--surface-alt)] p-6 text-center text-sm text-[var(--dim)]">
        {emptyText ??
          L(
            "రైతులు పెట్టిన పొలాలు ఇక్కడ మ్యాప్‌లో కనిపిస్తాయి.",
            "Farms farmers post will appear here on the map.",
          )}
      </div>
    );
  }
  if (failed) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--surface-alt)] p-6 text-center text-sm text-[var(--dim)]">
        {failedText ??
          L(
            "ఇక్కడ మ్యాప్ పనిచేయడం లేదు — కింద ఉన్న జాబితాలో అన్ని పొలాలు, ధరలు, ఫోన్ నంబర్లు ఉన్నాయి.",
            "The map isn't working here — the list below has every farm, price and phone number.",
          )}
      </div>
    );
  }
  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label={L("పొలాల మ్యాప్", "Farm map")}
    />
  );
}
