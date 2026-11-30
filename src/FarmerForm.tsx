import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { FIELDS } from "./fields";
import {
  createFarm,
  addListing,
  fileToBase64,
} from "./supabaseApi";
import {
  AP_CENTRE,
  DISTRICTS,
  PRODUCTS,
  UNITS,
  haversineKm,
  unitLabel,
  type Unit,
} from "./data";
import {
  isShortMapsLink,
  parsePastedLocation,
  type ParsedLocation,
} from "./parseLocation";
import { useLang } from "./i18n";
import { FarmMap } from "./MapView";

// Build-time input limits only (see the note in App.tsx) — data flows
// through supabaseApi.ts directly to Supabase, not through actions.


export interface PhotoState {
  dataBase64: string;
  mimeType: string;
  previewUrl: string;
}

/** Downscale big phone photos to a max 1600px JPEG before upload. */
async function processPhoto(file: File): Promise<PhotoState> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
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
        if (blob) {
          const encoded = await fileToBase64(blob);
          return { ...encoded, previewUrl: URL.createObjectURL(blob) };
        }
      }
    }
    URL.revokeObjectURL(url);
  } catch {
    /* fall through to the raw file */
  }
  const encoded = await fileToBase64(file);
  return { ...encoded, previewUrl: URL.createObjectURL(file) };
}

function PhotoPicker({
  label,
  photo,
  onChange,
}: {
  label: string;
  photo: PhotoState | null;
  onChange: (p: PhotoState | null) => void;
}) {
  const { L } = useLang();
  const [busy, setBusy] = useState(false);
  const handle = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onChange(await processPhoto(file));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <span className="text-sm font-semibold text-[var(--text)]">{label}</span>
      {photo ? (
        <div className="relative mt-2 overflow-hidden rounded-2xl border border-[var(--border)]">
          <img
            src={photo.previewUrl}
            alt={label}
            className="h-44 w-full object-cover"
          />
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={L(`${label} తీసేయండి`, `Remove ${label}`)}
            className="absolute right-2 top-2 rounded-full bg-[#14532d]/85 px-3 py-1 text-sm font-semibold text-white"
          >
            {L("తీసేయండి", "Remove")}
          </button>
        </div>
      ) : (
        <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-4 py-6 text-center">
          <span className="text-2xl" aria-hidden>
            📷
          </span>
          <span className="text-sm font-semibold text-[var(--accent)]">
            {busy
              ? L("ఫోటో చేరుస్తోంది…", "Adding the photo…")
              : L("నొక్కి ఫోటో చేర్చండి", "Tap to add a photo")}
          </span>
          <span className="text-xs text-[var(--dim)]">
            {L(
              "మీ అసలు పంట ఫోటో — కొనేవారికి నమ్మకం పెరుగుతుంది",
              "A real photo of your crop — buyers trust it more",
            )}
          </span>
          <input
            type="file"
            accept="image/*"
            aria-label={label}
            className="sr-only"
            onChange={handle}
          />
        </label>
      )}
    </div>
  );
}

export interface ListingDraft {
  productEn: string;
  custom: boolean;
  productTe: string;
  price: string;
  unit: Unit;
  photo: PhotoState | null;
}

export function emptyListing(): ListingDraft {
  return {
    productEn: "",
    custom: false,
    productTe: "",
    unit: "kg",
    photo: null,
    price: "",
  };
}

export function ListingEditor({
  draft,
  onChange,
  index,
}: {
  draft: ListingDraft;
  onChange: (d: ListingDraft) => void;
  index?: number;
}) {
  const { lang, L } = useLang();
  const set = (patch: Partial<ListingDraft>) => onChange({ ...draft, ...patch });
  const pickProduct = (value: string) => {
    if (value === "__custom") {
      set({ custom: true, productEn: "", productTe: "" });
      return;
    }
    const found = PRODUCTS.find((p) => p.en === value);
    if (found) set({ custom: false, productEn: found.en, productTe: found.te, unit: found.unit });
  };
  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor={`product-${index ?? "x"}`}
          className="text-sm font-semibold text-[var(--text)]"
        >
          {L("ఏమి అమ్ముతున్నారు?", "What are you selling?")}
        </label>
        <select
          id={`product-${index ?? "x"}`}
          aria-label={L("అమ్మే వస్తువు", "Item for sale")}
          value={draft.custom ? "__custom" : draft.productEn}
          onChange={(e) => pickProduct(e.target.value)}
          className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
        >
          <option value="">{L("ఎంచుకోండి…", "Choose…")}</option>
          {PRODUCTS.map((p) => (
            <option key={p.en} value={p.en}>
              {lang === "en" ? `${p.en} · ${p.te}` : `${p.te} · ${p.en}`}
            </option>
          ))}
          <option value="__custom">{L("ఇతర వస్తువు…", "Something else…")}</option>
        </select>
        {draft.custom && (
          <input
            {...FIELDS.addListing.listing.productEn}
            aria-label={L("వస్తువు పేరు", "Item name")}
            placeholder={L("వస్తువు పేరు (ఇంగ్లీషులో)", "Item name (in English)")}
            value={draft.productEn}
            onChange={(e) => set({ productEn: e.target.value })}
            className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`price-${index ?? "x"}`}
            className="text-sm font-semibold text-[var(--text)]"
          >
            {L("ధర (₹)", "Price (₹)")}
          </label>
          <input
            {...FIELDS.addListing.listing.priceInr}
            id={`price-${index ?? "x"}`}
            inputMode="numeric"
            placeholder={L("ఉదా: 30", "e.g. 30")}
            value={draft.price}
            onChange={(e) => set({ price: e.target.value.replace(/[^\d]/g, "") })}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
          />
        </div>
        <div>
          <label
            htmlFor={`unit-${index ?? "x"}`}
            className="text-sm font-semibold text-[var(--text)]"
          >
            {L("ధర దేనికి?", "Price per what?")}
          </label>
          <select
            id={`unit-${index ?? "x"}`}
            aria-label={L("కొలత", "Unit")}
            value={draft.unit}
            onChange={(e) => set({ unit: e.target.value as Unit })}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {unitLabel(u, lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <PhotoPicker
        label={L("పంట ఫోటో", "Crop photo")}
        photo={draft.photo}
        onChange={(p) => set({ photo: p })}
      />
    </div>
  );
}

function listingPayload(d: ListingDraft) {
  return {
    productEn: d.productEn.trim(),
    productTe: d.productTe.trim() ? d.productTe.trim() : undefined,
    priceInr: Number(d.price),
    unit: d.unit,
    availableToday: true,
    photo: d.photo
      ? { dataBase64: d.photo.dataBase64, mimeType: d.photo.mimeType }
      : null,
  };
}

function listingError(
  d: ListingDraft,
  L: (te: string, en: string) => string,
): string | null {
  if (!d.productEn.trim())
    return L("ఏమి అమ్ముతున్నారో ఎంచుకోండి.", "Choose what you are selling.");
  const price = Number(d.price);
  if (!d.price || !Number.isFinite(price) || price < 1)
    return L("ధర రూపాయల్లో రాయండి.", "Write the price in rupees.");
  return null;
}

type GpsState = "finding" | "ok" | "failed" | "idle";

/** Where the farm's location came from — shown to the poster so they
 *  can confirm whose place the pin is on before posting. */
type LocSource = "gps" | "paste" | "search" | "pin" | null;

/** Zoom of the editor mini-map while there is NO pin yet: a district-
 *  level view centred on AP_CENTRE (a view only — never a location).
 *  Kept at 10 so the whole visible map stays inside the tap guard in
 *  MapView (a tap is accepted within 0.2° of the anchor): at zoom 10
 *  this ~350px-wide map spans ~0.24° of longitude, so even an edge
 *  tap lands ~0.12° from the anchor and is accepted. */
const NO_PIN_ZOOM = 10;

/** One result in the place search: a real geocoded place (an Andhra
 *  Pradesh district HQ from the local list, or a Nominatim result
 *  biased to India / Andhra Pradesh) the poster can pick. Picking it
 *  moves the pin to ITS coordinates — never the phone's own city. */
interface PlaceResult {
  name: string;
  detail: string;
  lat: number;
  lng: number;
}

/** Name of the nearest district HQ to a point, as a "near …" hint —
 *  only when it is genuinely near (within ~60 km). */
function nearestDistrictName(c: { lat: number; lng: number }): string | null {
  let best: string | null = null;
  let bestKm = 60;
  for (const d of DISTRICTS) {
    const km = haversineKm(c, d);
    if (km < bestKm) {
      bestKm = km;
      best = d.name;
    }
  }
  return best;
}

export function FarmerForm({
  onDone,
  onCancel,
}: {
  onDone: (farmId: string) => void;
  onCancel: () => void;
}) {
  const { L } = useLang();
  const [farmerName, setFarmerName] = useState("");
  const [phone, setPhone] = useState("");
  // Privacy choice: hide the number from buyers (no number shown, no
  // Call button — WhatsApp only). Default OFF = number shown, as today.
  const [hidePhone, setHidePhone] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gps, setGps] = useState<GpsState>("idle");
  // The place name OF THE PIN — set only from the same source that set
  // the coordinates (a picked search result, a pasted link's place
  // name, or a reverse-geocode of the exact pin point). There is NO
  // free-typed village label any more: a typed name that disagrees
  // with the pin ("anakapalli" over Toronto GPS coordinates) was the
  // Scarborough bug. This is what gets saved as the farm's village.
  const [placeName, setPlaceName] = useState("");
  const [listings, setListings] = useState<ListingDraft[]>([emptyListing()]);
  const [error, setError] = useState<string | null>(null);
  // Location editing: GPS is the automatic default; the small pencil
  // opens the editor — tap the mini-map to drop the pin, re-take GPS,
  // or use the one small village-name box under the map as a shortcut.
  const [editingLoc, setEditingLoc] = useState(false);
  const [locEdited, setLocEdited] = useState(false);
  const [locSource, setLocSource] = useState<LocSource>(null);
  // True once the poster has set a location THEMSELVES (picked search
  // result, pasted link or map tap). The automatic GPS fix must
  // never overwrite it — the admin posting for a seller would
  // otherwise watch the seller's pin silently jump back to the
  // admin's own phone (or the GPS resolving late would clobber the
  // picked/pasted place).
  const userSetLoc = useRef(false);
  const triedGps = useRef(false);
  // The village-name shortcut box under the map. Behind the scenes it
  // still resolves a pasted Google Maps link / shared location /
  // plain coordinates (a seller's WhatsApp location), but the UI
  // never advertises that — it is presented as a name box only.
  const [placeText, setPlaceText] = useState("");
  const [remoteResults, setRemoteResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [locNote, setLocNote] = useState<string | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const searchAbort = useRef<AbortController | null>(null);
  // The name of the last picked result — the box then holds that name,
  // and the search effect must not re-search the name it just picked.
  const pickedText = useRef("");
  // "lat,lng" key of the point the pin is on; async name lookups
  // (reverse geocode) check it before writing, so a name fetched for
  // an old point can never land on a moved pin.
  const coordsKey = useRef("");

  // Reverse-geocode the name of the EXACT point the pin is on, so the
  // name shown beside the coordinates always belongs to those
  // coordinates: a GPS fix in Toronto reads "Scarborough, Toronto",
  // never a name meant for somewhere else. Best-effort — on any
  // failure the name stays blank and the coordinates speak for
  // themselves; a name is never guessed.
  const reverseName = async (c: { lat: number; lng: number }) => {
    const key = `${c.lat},${c.lng}`;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${c.lat}&lon=${c.lng}&zoom=14&addressdetails=1`,
      );
      if (!res.ok) return;
      const j = (await res.json()) as {
        address?: Record<string, string>;
      };
      if (coordsKey.current !== key) return; // the pin moved meanwhile
      const a = j.address ?? {};
      const primary =
        a.village || a.town || a.city || a.suburb || a.county || "";
      const secondary = a.state || a.city || "";
      const name = [primary, secondary]
        .filter((v, i, arr) => v && arr.indexOf(v) === i)
        .join(", ");
      if (name) setPlaceName(name);
    } catch {
      /* offline / blocked — coordinates alone are shown */
    }
  };

  // Set the pin AND its name from ONE source in one step — the two can
  // never disagree. With no name supplied, the name is looked up for
  // exactly these coordinates (reverse geocode above).
  const applyCoords = (
    c: { lat: number; lng: number },
    source: LocSource,
    name?: string | null,
  ) => {
    coordsKey.current = `${c.lat},${c.lng}`;
    setCoords(c);
    setLocSource(source);
    setLocEdited(true);
    if (name) {
      setPlaceName(name);
    } else {
      setPlaceName("");
      void reverseName(c);
    }
  };

  const findLocation = (explicit = false) => {
    if (!("geolocation" in navigator)) {
      setGps("failed");
      return;
    }
    setGps("finding");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // A location the poster set themselves wins over an automatic
        // fix that merely resolved late; only an explicit re-take
        // (the button below) replaces it.
        if (userSetLoc.current && !explicit) {
          setGps("ok");
          return;
        }
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        coordsKey.current = `${c.lat},${c.lng}`;
        setCoords(c);
        setGps("ok");
        setLocEdited(false);
        setLocSource("gps");
        // The name must describe THIS fix — clear any old name and
        // look up the name of the GPS point itself.
        setPlaceName("");
        void reverseName(c);
      },
      () => setGps("failed"),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  // Location comes from GPS automatically — the farmer is never asked to
  // type village/district when GPS works.
  useEffect(() => {
    if (triedGps.current) return;
    triedGps.current = true;
    findLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The pin exists ONLY at real coordinates — the farmer's GPS fix, a
  // picked village, a pasted seller location, or a tap on the map.
  // There is no default starting point any more: the old
  // `coords ?? AP_CENTRE` base showed the pin near Vijayawada
  // (16.5, 80.6) whenever GPS had no fix, and moving it from there
  // then SAVED that Vijayawada point as the farm's location.
  // A tap on the mini-map drops the pin at exactly the tapped spot;
  // applyCoords reverse-geocodes the name of that exact point, so the
  // name and coordinates under the map always belong together. This
  // is also the FIRST location a no-GPS poster ever sets: with no pin
  // yet the mini-map is centred on AP_CENTRE with invisible anchor
  // markers (see the editor render below), and a tap there goes
  // through this same path — the default centre itself is never saved.
  const handleMapTap = (c: { lat: number; lng: number }) => {
    applyCoords(c, "pin");
    userSetLoc.current = true;
    setLocError(null);
    setLocNote(
      L(
        "✓ పిన్ ఇక్కడ పెట్టాం — సరిగ్గా ఉంటే “అయింది ✓” నొక్కండి.",
        "✓ Pin placed here — if it looks right, tap “Done ✓”.",
      ),
    );
  };

  const setFromPaste = (p: ParsedLocation) => {
    applyCoords({ lat: p.lat, lng: p.lng }, "paste", p.placeName);
    userSetLoc.current = true;
    setLocError(null);
    const near = nearestDistrictName(p);
    setLocNote(
      L(
        `✓ పిన్ ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} వద్ద పెట్టాం${p.placeName ? ` · ${p.placeName}` : near ? ` · ${near} దగ్గర` : ""} — పైన మ్యాప్‌లో చూసి, సరిగ్గా ఉంటే “అయింది ✓” నొక్కండి.`,
        `✓ Pin set to ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}${p.placeName ? ` · ${p.placeName}` : near ? ` · near ${near}` : ""} — check it on the map above, then tap “Done ✓”.`,
      ),
    );
  };

  // The box holds a link / coordinates (not a place name): read the
  // location out of it and put the pin there.
  const applyPastedLocation = async () => {
    setLocError(null);
    setLocNote(null);
    const parsed = parsePastedLocation(placeText);
    if (parsed) {
      setFromPaste(parsed);
      return;
    }
    if (isShortMapsLink(placeText)) {
      // A short link carries no coordinates itself — the place only
      // appears after the redirect resolves. Try that; if the browser
      // won't follow it, say exactly what to do instead of guessing.
      setLocBusy(true);
      try {
        const res = await fetch(placeText.trim(), { redirect: "follow" });
        const resolved = parsePastedLocation(res.url ?? "");
        if (resolved) {
          setFromPaste(resolved);
          return;
        }
      } catch {
        /* fall through to the plain instruction below */
      } finally {
        setLocBusy(false);
      }
      setLocError(
        L(
          "ఈ చిన్న లింక్‌లో స్థానం లేదు — దాన్ని ఒకసారి తెరిచి, పూర్తి Google Maps లింక్ లేదా కోఆర్డినేట్లు కాపీ చేసి అతికించండి.",
          "That short link doesn't carry the location itself — open it once, then paste the full Google Maps link or the coordinates.",
        ),
      );
      return;
    }
    setLocError(
      L(
        "దీని నుండి స్థానం చదవలేకపోయాం — Google Maps లింక్ లేదా 17.73, 83.27 లాంటి కోఆర్డినేట్లు అతికించండి.",
        "Couldn't read a location from this — paste a Google Maps link or coordinates like 17.73, 83.27",
      ),
    );
  };

  // Instant local matches: the 26 Andhra Pradesh district HQs are
  // real places with real coordinates, so "anakapalli" can be picked
  // even before (or without) the online search answering.
  const localResults = (q: string): PlaceResult[] => {
    const n = q.trim().toLowerCase();
    if (n.length < 3) return [];
    return DISTRICTS.filter(
      (d) => d.name.toLowerCase().includes(n) || n.includes(d.name.toLowerCase()),
    )
      .slice(0, 3)
      .map((d) => ({
        name: d.name,
        detail: L("ఆంధ్రప్రదేశ్", "Andhra Pradesh"),
        lat: d.lat,
        lng: d.lng,
      }));
  };

  // Place-name search, geocoded for real: Nominatim restricted to
  // India (countrycodes=in) and biased to Andhra Pradesh (an AP
  // viewbox the results are ranked against, plus "Andhra Pradesh" in
  // the query) — a place name can NEVER resolve to the phone's own
  // city the way the old GPS-only pin did in Toronto. Debounced;
  // failures just leave the local district matches and the paste
  // option, with a plain note — no result is ever invented.
  useEffect(() => {
    const q = placeText.trim();
    if (
      q.length < 3 ||
      q === pickedText.current ||
      parsePastedLocation(q) ||
      isShortMapsLink(q)
    ) {
      setRemoteResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      searchAbort.current?.abort();
      const ctrl = new AbortController();
      searchAbort.current = ctrl;
      try {
        const url =
          "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&addressdetails=1&viewbox=76.4,19.9,86.4,12.5&bounded=0&q=" +
          encodeURIComponent(`${q}, Andhra Pradesh, India`);
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error("place search failed");
        const items = (await res.json()) as Array<{
          lat: string;
          lon: string;
          name?: string;
          display_name: string;
          address?: Record<string, string>;
        }>;
        const locals = localResults(q);
        const mapped: PlaceResult[] = [];
        for (const it of items) {
          const lat = Number(it.lat);
          const lng = Number(it.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          // Skip a remote twin of a local district result (~2 km).
          if (
            locals.some(
              (l) => Math.abs(l.lat - lat) < 0.02 && Math.abs(l.lng - lng) < 0.02,
            )
          )
            continue;
          const a = it.address ?? {};
          const name =
            it.name ||
            a.village ||
            a.town ||
            a.city ||
            a.suburb ||
            it.display_name.split(",")[0] ||
            q;
          const detail =
            [a.county || a.state_district || "", a.state || ""]
              .filter((v, i, arr) => v && arr.indexOf(v) === i)
              .join(", ") || it.display_name;
          mapped.push({ name, detail, lat, lng });
        }
        setRemoteResults(mapped);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setRemoteResults([]);
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeText]);

  // Picking a result is THE way a searched place reaches the pin:
  // pin, mini-map centre and place name all become the result's own.
  const pickResult = (r: PlaceResult) => {
    applyCoords({ lat: r.lat, lng: r.lng }, "search", r.name);
    userSetLoc.current = true;
    pickedText.current = r.name;
    setPlaceText(r.name);
    setRemoteResults([]);
    setLocError(null);
    setLocNote(
      L(
        `✓ పిన్ ${r.name} వద్ద పెట్టాం (${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}) — పైన మ్యాప్‌లో చూసి, సరిగ్గా ఉంటే “అయింది ✓” నొక్కండి.`,
        `✓ Pin set at ${r.name} (${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}) — check it on the map above, then tap “Done ✓”.`,
      ),
    );
  };

  const create = useMutation({
    mutationFn: async () => {
      // Only a REAL location is ever posted — the poster's GPS fix,
      // the seller's pasted location, or a tap on the map.
      // There is no default point to fall back to: with no real
      // location the post is blocked here.
      if (!coords)
        throw new Error(
          L(
            "మీ పంటను మ్యాప్‌లో చూపించడానికి స్థానం అవసరం — దయచేసి స్థానాన్ని అనుమతించండి, లేదా ✏️ నొక్కి మ్యాప్‌పై నొక్కి పిన్ పెట్టండి.",
            "Location is needed to show your crop on the map — please allow location, or tap ✏️ and drop the pin on the map.",
          ),
        );
      return createFarm({
        farmerName: farmerName.trim(),
        phone: phone.trim(),
        village: placeName.trim(),
        lat: coords.lat,
        lng: coords.lng,
        hidePhone,
        listings: listings.map(listingPayload),
      });
    },
    onSuccess: (res) => onDone(res.farmId),
    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : L("పెట్టడం కుదరలేదు. మళ్ళీ ప్రయత్నించండి.", "Couldn't post. Please try again."),
      ),
  });

  const submit = () => {
    setError(null);
    if (!farmerName.trim())
      return setError(L("మీ పేరు రాయండి.", "Write your name."));
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits))
      return setError(
        L(
          "కొనేవారు కాల్ చేసే 10 అంకెల మొబైల్ నంబర్ రాయండి.",
          "Write the 10-digit mobile number buyers will call.",
        ),
      );
    // Location is REQUIRED to post: without it the farm would have no
    // true place on the map, and no fallback point is ever invented
    // for it. Open the location editor so the farmer can allow GPS or
    // place the pin at their village right away.
    if (!coords) {
      setEditingLoc(true);
      return setError(
        L(
          "మీ పంటను మ్యాప్‌లో చూపించడానికి స్థానం అవసరం — దయచేసి స్థానాన్ని అనుమతించండి, లేదా ✏️ నొక్కి మ్యాప్‌పై నొక్కి పిన్ పెట్టండి.",
          "Location is needed to show your crop on the map — please allow location, or tap ✏️ and drop the pin on the map.",
        ),
      );
    }
    for (const d of listings) {
      const err = listingError(d, L);
      if (err) return setError(err);
    }
    create.mutate();
  };

  const inputCls =
    "mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]";
  const labelCls = "text-sm font-semibold text-[var(--text)]";

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <label htmlFor="farmer-name" className={labelCls}>
            {L("మీ పేరు", "Your name")}
          </label>
          <input
            {...FIELDS.createFarm.farmerName}
            id="farmer-name"
            placeholder={L("ఉదా: రమేష్ బాబు", "e.g. Ramesh Babu")}
            value={farmerName}
            onChange={(e) => setFarmerName(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="farmer-phone" className={labelCls}>
            {L("మొబైల్ నంబర్", "Mobile number")}{" "}
            <span className="font-normal text-[var(--dim)]">
              {hidePhone
                ? L("— రహస్యంగా ఉంటుంది, WhatsApp కోసం మాత్రమే", "— kept private, for WhatsApp only")
                : L("— కొనేవారు ఈ నంబర్‌కే కాల్ చేస్తారు", "— buyers will call this number")}
            </span>
          </label>
          <input
            {...FIELDS.createFarm.phone}
            id="farmer-phone"
            inputMode="tel"
            placeholder={L("10 అంకెల మొబైల్ నంబర్", "10-digit mobile number")}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputCls}
          />
          {/* Privacy toggle: one switch row. ON = the number is never
              shown to buyers and there is no Call button on any of
              this farm's cards — WhatsApp is the only contact. The
              number is still saved (WhatsApp + admin checks need it);
              it is simply never displayed. Default OFF. */}
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3 ring-1 ring-black/5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[var(--text)]">
                {L("🔒 నా నంబర్ కొనేవారికి దాచండి", "🔒 Hide my number from buyers")}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
                {L(
                  "కాల్స్ రావు, నంబర్ కనిపించదు. కొనేవారు WhatsApp లోనే మాట్లాడగలరు.",
                  "No calls, no number shown. Buyers can only WhatsApp you.",
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hidePhone}
              aria-label={L("నా నంబర్ కొనేవారికి దాచండి", "Hide my number from buyers")}
              onClick={() => setHidePhone((v) => !v)}
              className={`relative h-8 w-[52px] shrink-0 rounded-full shadow-inner transition-colors ${
                hidePhone ? "bg-[var(--accent)]" : "bg-[#cfc4a8]"
              }`}
            >
              <span
                aria-hidden
                className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                  hidePhone ? "left-[22px]" : "left-1"
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Location: taken automatically from GPS. A small pencil ✏️ beside
          it opens the editor — tap the mini-map to drop the pin at the
          exact spot, re-take the GPS fix, or use the small village-name
          box under the map as a shortcut. The place name shown is
          always the pin's own name. The location IS required to post
          (see submit): with no GPS fix and no real location entered,
          there is no true place to put the farm on the map, and no
          fallback point is ever invented for it. */}
      <section className="space-y-3">
        <div className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {coords ? (
                <>
                  <p className="text-sm font-semibold text-[var(--accent)]">
                    ✓{" "}
                    {locSource === "paste"
                      ? L(
                          "అమ్మేవారి స్థానం పెట్టాం — పోస్ట్ అయ్యేది ఇదే స్థానం",
                          "Seller's location is set — this is the location that will be posted",
                        )
                      : locSource === "search"
                        ? L(
                            "మీరు వెతికిన స్థానం పెట్టాం — కొనేవారు మ్యాప్‌లో మిమ్మల్ని కనుగొంటారు.",
                            "Your searched place is set — buyers will find you on the map.",
                          )
                        : locEdited
                          ? L("మీ పొలం స్థానం సరిచేయబడింది", "Your farm location is set")
                          : L(
                              "మీ పొలం స్థానం దొరికింది — కొనేవారు మ్యాప్‌లో మిమ్మల్ని కనుగొంటారు.",
                              "Your farm location was found — buyers will find you on the map.",
                            )}
                    {/* The name beside the claim is the PIN's own name
                        (same source as the coordinates below) — never a
                        separately typed label. */}
                    {placeName.trim() && (
                      <span className="text-[var(--text)]"> · {placeName.trim()}</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                    {!placeName.trim() &&
                      nearestDistrictName(coords) &&
                      ` · ${L(`${nearestDistrictName(coords)} దగ్గర`, `near ${nearestDistrictName(coords)}`)}`}
                  </p>
                  {!editingLoc && (
                    <button
                      type="button"
                      onClick={() => setEditingLoc(true)}
                      className="mt-1 text-left text-sm font-semibold text-[#14532d] underline decoration-dotted underline-offset-2"
                    >
                      {L(
                        "వేరేవారి కోసం పోస్ట్ చేస్తున్నారా? వారి స్థానం వాడండి →",
                        "Posting for a seller? Use their location instead →",
                      )}
                    </button>
                  )}
                </>
              ) : gps === "finding" ? (
                <p className="text-sm text-[var(--dim)]">
                  {L(
                    "📍 మీ స్థానం కనుగొంటోంది… ఫోన్ అడిగితే “Allow” నొక్కండి.",
                    "📍 Finding your location… if the phone asks, tap “Allow”.",
                  )}
                </p>
              ) : (
                <p className="text-sm font-semibold text-[var(--text)]">
                  {L(
                    "📍 స్థానం ఇంకా దొరకలేదు",
                    "📍 Location not found yet",
                  )}
                </p>
              )}
              {gps === "failed" && !coords && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {L(
                    "పోస్ట్ చేయడానికి స్థానం తప్పనిసరి — ఫోన్‌లో GPS ఆన్ చేసి మళ్ళీ ప్రయత్నించండి, లేదా ✏️ నొక్కి మ్యాప్‌పై నొక్కి పిన్ పెట్టండి.",
                    "A location is required to post — turn on GPS and try again, or tap ✏️ and drop the pin on the map.",
                  )}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEditingLoc((v) => !v)}
              aria-expanded={editingLoc}
              aria-label={L("స్థానం మార్చండి", "Edit location")}
              title={L("స్థానం మార్చండి", "Edit location")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-base shadow-md ring-1 ring-black/10"
            >
              ✏️
            </button>
          </div>

          {editingLoc && (
            <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3 pb-1">
              {/* The map IS the picker: one short instruction line,
                  then the mini-map — tap anywhere on it and the pin
                  drops at exactly that spot, with the name +
                  coordinates line under the map updating to the tapped
                  point (reverse-geocoded). No arrow buttons anywhere.
                  Under the map sits ONE small village-name box, a
                  shortcut only: pick a suggestion and the pin moves
                  there; a name that matches nothing says plainly to
                  tap the map instead and leaves the pin where it is.
                  (Behind the scenes the box still resolves a pasted
                  Maps link / coordinates from a seller's WhatsApp
                  message — the UI never advertises it.) */}
              <p className="text-sm font-semibold text-[var(--text)]">
                {L(
                  "👆 మీ పొలం ఉన్న చోట మ్యాప్‌పై నొక్కి పిన్ పెట్టండి.",
                  "👆 Tap the map to drop the pin on your farm.",
                )}
              </p>
              <div>
                {/* The mini-map renders ALWAYS — with no GPS fix and
                    no pin yet it used to be replaced by a text panel,
                    which left a no-GPS poster with no map to tap even
                    though tapping is the primary picker. With no pin
                    it now centres on AP_CENTRE at a district-level
                    zoom as a VIEW ONLY (never saved — posting still
                    requires a real location) and carries NO visible
                    pin: the two places are invisible calibration
                    anchors at the centre and a known +0.01° longitude
                    east of it, which is exactly the marker pair
                    MapView's tap conversion anchors on, so a tap
                    drops the pin at the tapped spot through the same
                    handleMapTap path as when a pin already exists.
                    Once a pin exists the map centres on it at street
                    zoom, as before. */}
                <div className="relative h-52 overflow-hidden rounded-2xl ring-1 ring-black/10">
                  <FarmMap
                    places={
                      coords
                        ? [
                            {
                              label: L("మీ పొలం", "Your farm"),
                              lat: coords.lat,
                              lng: coords.lng,
                              initial: "📍",
                            },
                          ]
                        : [
                            {
                              label: "",
                              lat: AP_CENTRE.lat,
                              lng: AP_CENTRE.lng,
                              calibration: true,
                            },
                            {
                              label: "",
                              lat: AP_CENTRE.lat,
                              lng: AP_CENTRE.lng + 0.01,
                              calibration: true,
                            },
                          ]
                    }
                    selectSignal={null}
                    onSelect={() => {}}
                    onMapTap={handleMapTap}
                    center={coords ?? AP_CENTRE}
                    zoom={coords ? 16 : NO_PIN_ZOOM}
                    failedText={L(
                      "ఇక్కడ మ్యాప్ పనిచేయడం లేదు — GPS మళ్ళీ తీసుకోండి, లేదా కింద మీ ఊరు పేరు రాసి ఎంచుకోండి.",
                      "The map isn't working here — re-take GPS, or type your village name below and pick it.",
                    )}
                  />
                </div>
                {!coords && (
                  <p className="mt-1.5 text-xs text-[var(--dim)]">
                    {L(
                      "ఇంకా పిన్ లేదు — పైన మ్యాప్‌పై నొక్కండి, లేదా “🎯 నా స్థానం” నొక్కండి, లేదా కింద మీ ఊరు పేరు రాసి ఎంచుకోండి. నిజమైన స్థానం లేకుండా పోస్ట్ కాదు.",
                      "No pin yet — tap the map above, tap “🎯 My location”, or type your village name below and pick it. Nothing posts without a real location.",
                    )}
                  </p>
                )}
                {coords && (
                  <p className="mt-1.5 text-xs text-[var(--dim)]">
                    📍{" "}
                    {placeName.trim()
                      ? placeName.trim()
                      : L("పేరు ఇంకా తెలియదు", "Name not known yet")}{" "}
                    · {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-black/5">
                <label htmlFor="place-search" className={labelCls}>
                  {L("లేదా మీ ఊరు పేరు రాయండి", "Or type your village name")}
                </label>
                <input
                  id="place-search"
                  type="text"
                  autoComplete="off"
                  aria-label={L("ఊరు పేరు రాయండి", "Type your village name")}
                  placeholder={L("ఉదా: అనకాపల్లి", "e.g. Anakapalli")}
                  value={placeText}
                  onChange={(e) => {
                    setPlaceText(e.target.value);
                    setLocError(null);
                    setLocNote(null);
                  }}
                  className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
                />
                {(() => {
                  const pasted = parsePastedLocation(placeText);
                  const shortLink = !pasted && isShortMapsLink(placeText);
                  if (pasted || shortLink) {
                    return (
                      <button
                        type="button"
                        onClick={applyPastedLocation}
                        disabled={locBusy}
                        className="mt-2 w-full rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm disabled:opacity-50"
                      >
                        {locBusy
                          ? L("లింక్ తెరుస్తోంది…", "Opening the link…")
                          : L("📌 ఈ స్థానం వాడండి", "📌 Use this location")}
                      </button>
                    );
                  }
                  const locals = localResults(placeText);
                  const shown = [...locals, ...remoteResults];
                  if (placeText.trim().length >= 3 && placeText.trim() !== pickedText.current) {
                    if (shown.length > 0) {
                      return (
                        <ul className="mt-2 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)]" aria-label={L("స్థాన ఫలితాలు", "Place results")}>
                          {shown.map((r, i) => (
                            <li key={`${r.name}-${r.lat}-${r.lng}-${i}`}>
                              <button
                                type="button"
                                onClick={() => pickResult(r)}
                                className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[var(--surface-alt)]"
                              >
                                <span aria-hidden>📍</span>
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-bold text-[var(--text)]">{r.name}</span>
                                  <span className="block truncate text-xs text-[var(--dim)]">{r.detail}</span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      );
                    }
                    return (
                      <p className="mt-2 text-xs text-[var(--dim)]">
                        {searching
                          ? L("వెతుకుతోంది…", "Searching…")
                          : L(
                              "ఆ పేరు కనుగొనలేకపోయాం — బదులుగా పైన మ్యాప్‌పై నొక్కండి.",
                              "Couldn't find that name — tap the map instead.",
                            )}
                      </p>
                    );
                  }
                  return null;
                })()}
                {locError && (
                  <p role="alert" className="mt-2 rounded-xl bg-[#fdeceb] px-3 py-2 text-sm font-semibold text-[#8c2b12]">
                    {locError}
                  </p>
                )}
                {locNote && (
                  <p className="mt-2 rounded-xl bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#14532d]">
                    {locNote}
                  </p>
                )}
              </div>

              {/* Sticky action row: while the editor is open these two
                  buttons stay pinned ABOVE the floating bottom bar /
                  keyboard with clear spacing, fully visible and
                  tappable — never half-hidden behind the bar. */}
              <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 flex gap-2 rounded-3xl bg-[var(--surface-alt)] px-1 py-2">
                <button
                  type="button"
                  onClick={() => findLocation(true)}
                  className="flex-1 rounded-full bg-[var(--surface)] px-4 py-3 text-sm font-bold text-[#14532d] shadow-sm ring-1 ring-black/10"
                >
                  {L("🎯 నా స్థానం", "🎯 My location")}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingLoc(false)}
                  className="flex-1 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-extrabold text-white shadow-sm"
                >
                  {L("అయింది ✓", "Done ✓")}
                </button>
              </div>
            </div>
          )}
        </div>

        {!editingLoc && !coords && gps !== "ok" && gps !== "finding" && (
          <button
            type="button"
            onClick={() => findLocation(true)}
            className="w-full rounded-full bg-[var(--accent)] px-4 py-3 text-base font-bold text-[var(--accent-ink)] shadow-md"
          >
            {L("📍 నా స్థానం కనుగొనండి", "📍 Find my location")}
          </button>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--text)]">
          {L("ఏమి అమ్ముతున్నారు?", "What are you selling?")}
        </h2>
        {listings.map((draft, i) => (
          <div
            key={i}
            className="rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-base font-bold text-[var(--text)]">
                {L(`వస్తువు ${i + 1}`, `Item ${i + 1}`)}
              </span>
              {listings.length > 1 && (
                <button
                  type="button"
                  aria-label={L(`వస్తువు ${i + 1} తీసేయండి`, `Remove item ${i + 1}`)}
                  onClick={() => setListings(listings.filter((_, j) => j !== i))}
                  className="rounded-full bg-[var(--surface-alt)] px-3 py-1 text-sm font-semibold text-[var(--terra)]"
                >
                  {L("తీసేయండి", "Remove")}
                </button>
              )}
            </div>
            <ListingEditor
              index={i}
              draft={draft}
              onChange={(d) =>
                setListings(listings.map((x, j) => (j === i ? d : x)))
              }
            />
          </div>
        ))}
        {listings.length < 20 && (
          <button
            type="button"
            onClick={() => setListings([...listings, emptyListing()])}
            className="w-full rounded-full border-2 border-dashed border-[var(--border)] px-4 py-3 text-base font-bold text-[var(--accent)]"
          >
            {L("+ మరో వస్తువు చేర్చండి", "+ Add another item")}
          </button>
        )}
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-[#fdeceb] px-4 py-3 text-sm font-semibold text-[#8c2b12]">
          {error}
        </p>
      )}

      <div className="flex gap-3 pb-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-base font-bold text-[var(--text)]"
        >
          {L("వద్దు", "Cancel")}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={create.isPending}
          className="flex-1 rounded-full bg-[var(--turmeric)] px-5 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-md disabled:opacity-60"
        >
          {create.isPending
            ? L("పెడుతోంది…", "Posting…")
            : L("పెట్టండి — ఉచితం", "Post — it's free")}
        </button>
      </div>
      <p className="pb-2 text-center text-xs text-[var(--dim)]">
        {hidePhone
          ? L(
              "కమిషన్ లేదు, మధ్యవర్తి లేదు. మీ నంబర్ కొనేవారికి కనిపించదు — వారు WhatsApp లోనే మాట్లాడతారు.",
              "No commission, no middleman. Your number stays hidden from buyers — they can only WhatsApp you.",
            )
          : L(
              "కమిషన్ లేదు, మధ్యవర్తి లేదు. మీ నంబర్ కొనేవారికి కనిపిస్తుంది — వారు నేరుగా మీకే కాల్ చేస్తారు.",
              "No commission, no middleman. Your number is shown to buyers — they call you directly.",
            )}
      </p>
    </div>
  );
}

export function AddListingForm({
  farmId,
  farmName,
  onDone,
  onCancel,
}: {
  farmId: string;
  farmName: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { lang, L } = useLang();
  const [draft, setDraft] = useState<ListingDraft>(emptyListing());
  const [error, setError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: async () =>
      addListing({ farmId, listing: listingPayload(draft) }),
    onSuccess: onDone,
    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : L("చేర్చడం కుదరలేదు. మళ్ళీ ప్రయత్నించండి.", "Couldn't add it. Please try again."),
      ),
  });
  const submit = () => {
    setError(null);
    const err = listingError(draft, L);
    if (err) return setError(err);
    add.mutate();
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--dim)]">
        {lang === "en" ? (
          <>
            A new item for{" "}
            <strong className="text-[var(--text)]">{farmName}</strong>'s farm
          </>
        ) : (
          <>
            <strong className="text-[var(--text)]">{farmName}</strong>{" "}
            పొలానికి కొత్త వస్తువు
          </>
        )}
      </p>
      <ListingEditor draft={draft} onChange={setDraft} />
      {error && (
        <p role="alert" className="rounded-2xl bg-[#fdeceb] px-4 py-3 text-sm font-semibold text-[#8c2b12]">
          {error}
        </p>
      )}
      <div className="flex gap-3 pb-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-base font-bold text-[var(--text)]"
        >
          {L("వద్దు", "Cancel")}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={add.isPending}
          className="flex-1 rounded-full bg-[var(--turmeric)] px-5 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-md disabled:opacity-60"
        >
          {add.isPending
            ? L("చేరుస్తోంది…", "Adding…")
            : L("ఈ వస్తువు చేర్చండి", "Add this item")}
        </button>
      </div>
    </div>
  );
}
