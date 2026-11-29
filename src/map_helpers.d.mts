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
export function mapsSearchUrl(place: PlaceRef): string | null;
export function mapsDirectionsUrl(
  destination: PlaceRef,
  options?: {
    origin?: { lat: number; lng: number };
    travelmode?: "driving" | "walking" | "bicycling" | "transit";
  },
): string | null;
export function mountMap(
  container: HTMLElement,
  options: Record<string, unknown>,
  onUnavailable: () => void,
): { selectPlace: (index: number | null) => void; remove?: () => void } | null;
export function mountPlaceListMap(
  container: HTMLElement,
  options: Record<string, unknown> & { rows: HTMLElement[] },
  onUnavailable: () => void,
): { selectPlace: (index: number | null) => void; remove?: () => void } | null;
