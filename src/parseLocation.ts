// Parsing a location a seller pasted into the posting form.
//
// Sellers share their farm's location on WhatsApp as a Google Maps
// link, a WhatsApp location pin (which arrives as a maps link), or
// plain typed coordinates. This parser pulls the coordinates out of
// whatever was pasted. It NEVER invents a location: when the pasted
// text carries no usable coordinates it returns null and the form
// says so plainly, instead of falling back to any default place.

export interface ParsedLocation {
  lat: number;
  lng: number;
  /** Place name carried by the link itself (e.g. /place/<name>/), if any. */
  placeName: string | null;
}

function validPair(latS: string, lngS: string): { lat: number; lng: number } | null {
  const lat = Number(latS);
  const lng = Number(lngS);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

function placeNameFrom(text: string): string | null {
  const m = text.match(/\/place\/([^/@?]+)/);
  if (m?.[1]) {
    try {
      const name = decodeURIComponent(m[1].replace(/\+/g, " ")).trim();
      // A /place/ segment that is itself just coordinates is not a name.
      if (name && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(name)) return name;
    } catch {
      /* malformed encoding — no name */
    }
  }
  return null;
}

export function parsePastedLocation(raw: string): ParsedLocation | null {
  const text = raw.trim();
  if (!text) return null;
  const placeName = placeNameFrom(text);
  const done = (p: { lat: number; lng: number } | null) =>
    p ? { ...p, placeName } : null;

  // Google Maps place data: …!8m2!3d<lat>!4d<lng> — the pin itself.
  let m = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (m?.[1] && m[2]) {
    const p = done(validPair(m[1], m[2]));
    if (p) return p;
  }
  // Map-centre form: …/@<lat>,<lng>,17z
  m = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (m?.[1] && m[2]) {
    const p = done(validPair(m[1], m[2]));
    if (p) return p;
  }
  // Query forms: ?q= / ?query= / ?ll= / ?destination= / ?center= with a
  // comma (raw or %2C). Covers google.com/maps?q=…, the WhatsApp
  // location link maps.google.com/?q=…, and maps/search/?api=1&query=….
  m = text.match(
    /[?&](?:q|query|ll|sll|destination|center)=(-?\d+(?:\.\d+)?)(?:%2C|,)(-?\d+(?:\.\d+)?)/i,
  );
  if (m?.[1] && m[2]) {
    const p = done(validPair(m[1], m[2]));
    if (p) return p;
  }
  // Plain typed coordinates anywhere in the pasted text: "17.73, 83.27".
  m = text.match(/(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (m?.[1] && m[2]) {
    const p = done(validPair(m[1], m[2]));
    if (p) return p;
  }
  return null;
}

/**
 * True for a Maps short link (maps.app.goo.gl, goo.gl/maps) — these
 * carry NO coordinates in the link itself; the location only appears
 * after the redirect resolves, so the form tries resolving it and
 * otherwise asks for the full link or the coordinates.
 */
export function isShortMapsLink(raw: string): boolean {
  return /maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\//i.test(raw);
}
