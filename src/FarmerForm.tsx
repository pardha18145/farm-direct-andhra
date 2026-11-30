import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { FIELDS } from "./fields";
import {
  createFarm,
  addListing,
  fileToBase64,
} from "./supabaseApi";
import { AP_CENTRE, PRODUCTS, UNITS, unitLabel, type Unit } from "./data";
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

/** One nudge step for the pin on the mini map: ~120 metres. */
const NUDGE = 0.0011;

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
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gps, setGps] = useState<GpsState>("idle");
  const [village, setVillage] = useState("");
  const [listings, setListings] = useState<ListingDraft[]>([emptyListing()]);
  const [error, setError] = useState<string | null>(null);
  // Location editing: GPS is the automatic default; the small pencil
  // opens the editor (village name, mini-map pin nudge, GPS re-take).
  const [editingLoc, setEditingLoc] = useState(false);
  const [locEdited, setLocEdited] = useState(false);
  const triedGps = useRef(false);

  const findLocation = () => {
    if (!("geolocation" in navigator)) {
      setGps("failed");
      return;
    }
    setGps("finding");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGps("ok");
        setLocEdited(false);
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

  const spot = coords ?? AP_CENTRE;
  const nudgePin = (dLat: number, dLng: number) => {
    setCoords({
      lat: Math.min(90, Math.max(-90, spot.lat + dLat)),
      lng: Math.min(180, Math.max(-180, spot.lng + dLng)),
    });
    setLocEdited(true);
  };

  const create = useMutation({
    mutationFn: async () => {
      // Only the farmer's REAL location is ever posted — the GPS fix
      // or a pin they placed themselves. `spot` (the AP-centre picker
      // starting point) must never be saved as the farm's location:
      // that silently pinned GPS-less farms near Vijayawada.
      if (!coords)
        throw new Error(
          L(
            "మీ పంటను మ్యాప్‌లో చూపించడానికి స్థానం అవసరం — దయచేసి స్థానాన్ని అనుమతించండి లేదా మ్యాప్‌లో మీ ఊరు ఎంచుకోండి.",
            "Location is needed to show your crop on the map — please allow location or pick your village on the map.",
          ),
        );
      return createFarm({
        farmerName: farmerName.trim(),
        phone: phone.trim(),
        village: village.trim(),
        lat: coords.lat,
        lng: coords.lng,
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
          "మీ పంటను మ్యాప్‌లో చూపించడానికి స్థానం అవసరం — దయచేసి స్థానాన్ని అనుమతించండి లేదా మ్యాప్‌లో మీ ఊరు ఎంచుకోండి.",
          "Location is needed to show your crop on the map — please allow location or pick your village on the map.",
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

  const nudgeBtn =
    "flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] text-base font-bold text-[#14532d] shadow-md ring-1 ring-black/10";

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
              {L("— కొనేవారు ఈ నంబర్‌కే కాల్ చేస్తారు", "— buyers will call this number")}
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
        </div>
      </section>

      {/* Location: taken automatically from GPS. A small pencil ✏️ beside
          it opens the editor — type the village / place name, nudge the
          pin on a small map, or re-take the GPS fix. The location IS
          required to post (see submit): with no GPS fix and no pin the
          farmer places, there is no true place to put the farm on the
          map, and no fallback point is ever invented for it. */}
      <section className="space-y-3">
        <div className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {gps === "ok" ? (
                <p className="text-sm font-semibold text-[var(--accent)]">
                  ✓{" "}
                  {locEdited
                    ? L("మీ పొలం స్థానం సరిచేయబడింది", "Your farm location is set")
                    : L(
                        "మీ పొలం స్థానం దొరికింది — కొనేవారు మ్యాప్‌లో మిమ్మల్ని కనుగొంటారు.",
                        "Your farm location was found — buyers will find you on the map.",
                      )}
                  {village.trim() && (
                    <span className="text-[var(--text)]"> · {village.trim()}</span>
                  )}
                </p>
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
                  {village.trim() && <span> · {village.trim()}</span>}
                </p>
              )}
              {gps === "failed" && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {L(
                    "పోస్ట్ చేయడానికి స్థానం తప్పనిసరి — ఫోన్‌లో GPS ఆన్ చేసి మళ్ళీ ప్రయత్నించండి, లేదా ✏️ నొక్కి మ్యాప్‌లో మీ ఊరి దగ్గర పిన్ పెట్టండి.",
                    "A location is required to post — turn on GPS and try again, or tap ✏️ and place the pin at your village on the map.",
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
            <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
              <div>
                <label htmlFor="farmer-village" className={labelCls}>
                  {L("మీ ఊరు / ప్లేస్ పేరు", "Your village / place name")}{" "}
                  <span className="font-normal text-[var(--dim)]">
                    {L("(కావాలంటేనే)", "(only if you want)")}
                  </span>
                </label>
                <input
                  {...FIELDS.createFarm.village}
                  id="farmer-village"
                  placeholder={L("ఉదా: పెందుర్తి", "e.g. Pendurthi")}
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  {L("మ్యాప్‌లో పిన్", "Pin on the map")}
                </p>
                <div className="relative mt-1.5 h-44 overflow-hidden rounded-2xl ring-1 ring-black/10">
                  <FarmMap
                    places={[
                      {
                        label: L("మీ పొలం", "Your farm"),
                        lat: spot.lat,
                        lng: spot.lng,
                        initial: "📍",
                      },
                    ]}
                    selectSignal={null}
                    onSelect={() => {}}
                    center={spot}
                    zoom={16}
                    failedText={L(
                      "ఇక్కడ మ్యాప్ పనిచేయడం లేదు — బాణాలతో పిన్ జరపవచ్చు, లేదా GPS మళ్ళీ తీసుకోండి.",
                      "The map isn't working here — you can still move the pin with the arrows, or re-take GPS.",
                    )}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="min-w-0 text-xs text-[var(--dim)]">
                    {L(
                      "పిన్ కొంచెం తప్పుగా ఉంటే బాణాలతో జరపండి (ఒక్క నొక్కుకు ~120 మీ.)",
                      "If the pin is a little off, move it with the arrows (~120 m per tap)",
                    )}
                  </p>
                  <div className="grid shrink-0 grid-cols-3 gap-1" aria-label={L("పిన్ జరపండి", "Move the pin")}>
                    <span />
                    <button type="button" onClick={() => nudgePin(NUDGE, 0)} aria-label={L("పిన్‌ను పైకి జరపండి", "Move pin up")} className={nudgeBtn}>↑</button>
                    <span />
                    <button type="button" onClick={() => nudgePin(0, -NUDGE)} aria-label={L("పిన్‌ను ఎడమకు జరపండి", "Move pin left")} className={nudgeBtn}>←</button>
                    <button type="button" onClick={() => nudgePin(-NUDGE, 0)} aria-label={L("పిన్‌ను కిందికి జరపండి", "Move pin down")} className={nudgeBtn}>↓</button>
                    <button type="button" onClick={() => nudgePin(0, NUDGE)} aria-label={L("పిన్‌ను కుడికి జరపండి", "Move pin right")} className={nudgeBtn}>→</button>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={findLocation}
                  className="flex-1 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[#14532d] shadow-sm ring-1 ring-black/10"
                >
                  {L("📍 నా GPS స్థానం మళ్ళీ తీసుకోండి", "📍 Re-take my GPS location")}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingLoc(false)}
                  className="flex-1 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm"
                >
                  {L("అయింది ✓", "Done ✓")}
                </button>
              </div>
            </div>
          )}
        </div>

        {!editingLoc && gps !== "ok" && gps !== "finding" && (
          <button
            type="button"
            onClick={findLocation}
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
        {L(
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
