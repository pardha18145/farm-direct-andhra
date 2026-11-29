import { useEffect, useRef, useState } from "react";
import { mountMap } from "./map_helpers.mjs";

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
  /** True when the farmer has something available today — green "online" dot on the pin face. */
  online?: boolean;
  /** True for the freshest farm (posted within the last day) — pin pulses with a sunny glow ring. */
  fresh?: boolean;
  /** Telugu "posted … ago" label shown under the fresh pin, e.g. "2 నిమిషాల క్రితం పెట్టారు". */
  freshLabel?: string;
}

interface MapHandle {
  selectPlace: (index: number | null) => void;
  remove?: () => void;
}

interface Props {
  places: MapFarmPlace[];
  /** Increment nonce to force the map to select this index (card click). */
  selectSignal: { index: number; nonce: number } | null;
  onSelect: (index: number | null) => void;
  /** Reports when the map control cannot run, so surrounding copy can adapt. */
  onUnavailableChange?: (unavailable: boolean) => void;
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
export function FarmMap({ places, selectSignal, onSelect, onUnavailableChange }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MapHandle | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onUnavailableChange?.(failed);
  }, [failed, onUnavailableChange]);

  const placesKey = places.map((p) => `${p.lat},${p.lng}`).join("|");

  useEffect(() => {
    setFailed(false);
    if (!containerRef.current || places.length === 0) return;
    containerRef.current.innerHTML = "";
    const handle = mountMap(
      containerRef.current,
      {
        places,
        baseStyle: "light",
        marker: (place: PlaceRef, _index: number, selected: boolean) => {
          const p = place as MapFarmPlace;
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
          return `<div class="fpin${selected ? " fpin--on" : ""}${p.dim ? " fpin--dim" : ""}"><div class="fpin-face">${pulse}<div class="fpin-img">${face}</div>${badge}${dot}</div>${price}${fresh}</div>`;
        },
        onSelectPlace: (index: number | null) => onSelectRef.current(index),
      },
      () => setFailed(true),
    ) as MapHandle | null;
    handleRef.current = handle;
    return () => {
      try {
        handle?.remove?.();
      } catch {
        /* control already gone */
      }
      handleRef.current = null;
    };
    // placesKey captures the coordinate set; places identity changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey]);

  useEffect(() => {
    if (selectSignal) {
      try {
        handleRef.current?.selectPlace(selectSignal.index);
      } catch {
        /* map not mounted */
      }
    }
  }, [selectSignal]);

  if (places.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--surface-alt)] p-6 text-center text-sm text-[var(--dim)]">
        రైతులు పెట్టిన పొలాలు ఇక్కడ మ్యాప్‌లో కనిపిస్తాయి.
      </div>
    );
  }
  if (failed) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--surface-alt)] p-6 text-center text-sm text-[var(--dim)]">
        ఇక్కడ మ్యాప్ పనిచేయడం లేదు — కింద ఉన్న జాబితాలో అన్ని పొలాలు, ధరలు,
        ఫోన్ నంబర్లు ఉన్నాయి.
      </div>
    );
  }
  return <div ref={containerRef} className="h-full w-full" aria-label="పొలాల మ్యాప్" />;
}
