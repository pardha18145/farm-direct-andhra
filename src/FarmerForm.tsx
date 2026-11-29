import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  createFarm,
  addListing,
  fileToBase64,
} from "./supabaseApi";
import { AP_CENTRE, PRODUCTS, UNITS, UNIT_LABEL, type Unit } from "./data";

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
            aria-label={`${label} తీసేయండి`}
            className="absolute right-2 top-2 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white"
          >
            తీసేయండి
          </button>
        </div>
      ) : (
        <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-4 py-6 text-center">
          <span className="text-2xl" aria-hidden>
            📷
          </span>
          <span className="text-sm font-semibold text-[var(--accent)]">
            {busy ? "ఫోటో చేరుస్తోంది…" : "నొక్కి ఫోటో చేర్చండి"}
          </span>
          <span className="text-xs text-[var(--dim)]">
            మీ అసలు పంట ఫోటో — కొనేవారికి నమ్మకం పెరుగుతుంది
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
          ఏమి అమ్ముతున్నారు?
        </label>
        <select
          id={`product-${index ?? "x"}`}
          aria-label="అమ్మే వస్తువు"
          value={draft.custom ? "__custom" : draft.productEn}
          onChange={(e) => pickProduct(e.target.value)}
          className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
        >
          <option value="">ఎంచుకోండి…</option>
          {PRODUCTS.map((p) => (
            <option key={p.en} value={p.en}>
              {p.te} · {p.en}
            </option>
          ))}
          <option value="__custom">ఇతర వస్తువు…</option>
        </select>
        {draft.custom && (
          <input
            maxLength={60}
            aria-label="వస్తువు పేరు"
            placeholder="వస్తువు పేరు (ఇంగ్లీషులో)"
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
            ధర (₹)
          </label>
          <input
            type="number" min={1} max={1000000} step={1}
            id={`price-${index ?? "x"}`}
            inputMode="numeric"
            placeholder="ఉదా: 30"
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
            ధర దేనికి?
          </label>
          <select
            id={`unit-${index ?? "x"}`}
            aria-label="కొలత"
            value={draft.unit}
            onChange={(e) => set({ unit: e.target.value as Unit })}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)]"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABEL[u]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <PhotoPicker
        label="పంట ఫోటో"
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

function listingError(d: ListingDraft): string | null {
  if (!d.productEn.trim()) return "ఏమి అమ్ముతున్నారో ఎంచుకోండి.";
  const price = Number(d.price);
  if (!d.price || !Number.isFinite(price) || price < 1)
    return "ధర రూపాయల్లో రాయండి.";
  return null;
}

type GpsState = "finding" | "ok" | "failed" | "idle";

export function FarmerForm({
  onDone,
  onCancel,
}: {
  onDone: (farmId: string) => void;
  onCancel: () => void;
}) {
  const [farmerName, setFarmerName] = useState("");
  const [phone, setPhone] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gps, setGps] = useState<GpsState>("idle");
  const [village, setVillage] = useState("");
  const [listings, setListings] = useState<ListingDraft[]>([emptyListing()]);
  const [error, setError] = useState<string | null>(null);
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

  const create = useMutation({
    mutationFn: async () => {
      const spot = coords ?? AP_CENTRE;
      return createFarm({
        farmerName: farmerName.trim(),
        phone: phone.trim(),
        village: village.trim(),
        lat: spot.lat,
        lng: spot.lng,
        listings: listings.map(listingPayload),
      });
    },
    onSuccess: (res) => onDone(res.farmId),
    onError: (e) => setError(e instanceof Error ? e.message : "పెట్టడం కుదరలేదు. మళ్ళీ ప్రయత్నించండి."),
  });

  const submit = () => {
    setError(null);
    if (!farmerName.trim()) return setError("మీ పేరు రాయండి.");
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits))
      return setError("కొనేవారు కాల్ చేసే 10 అంకెల మొబైల్ నంబర్ రాయండి.");
    for (const d of listings) {
      const err = listingError(d);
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
          <label htmlFor="farmer-name" className={labelCls}>మీ పేరు</label>
          <input
            maxLength={80}
            id="farmer-name"
            placeholder="ఉదా: రమేష్ బాబు"
            value={farmerName}
            onChange={(e) => setFarmerName(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="farmer-phone" className={labelCls}>
            మొబైల్ నంబర్{" "}
            <span className="font-normal text-[var(--dim)]">— కొనేవారు ఈ నంబర్‌కే కాల్ చేస్తారు</span>
          </label>
          <input
            maxLength={15}
            id="farmer-phone"
            inputMode="tel"
            placeholder="10 అంకెల మొబైల్ నంబర్"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputCls}
          />
        </div>
      </section>

      <section className="space-y-3">
        {gps === "ok" ? (
          <p className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--accent)]">
            ✓ మీ పొలం స్థానం దొరికింది — కొనేవారు మ్యాప్‌లో మిమ్మల్ని కనుగొంటారు.
          </p>
        ) : gps === "finding" ? (
          <p className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
            📍 మీ స్థానం కనుగొంటోంది… ఫోన్ అడిగితే “Allow” నొక్కండి.
          </p>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={findLocation}
              className="w-full rounded-full bg-[var(--accent)] px-4 py-3 text-base font-bold text-[var(--accent-ink)] shadow-md"
            >
              📍 నా స్థానం కనుగొనండి
            </button>
            {gps === "failed" && (
              <p className="text-sm text-[var(--dim)]">
                స్థానం దొరకలేదు. ఫోన్‌లో GPS ఆన్ చేసి మళ్ళీ నొక్కండి — లేదా
                కింద మీ ఊరి పేరు రాయండి, కొనేవారు కాల్ చేసి దారి అడుగుతారు.
              </p>
            )}
            <div>
              <label htmlFor="farmer-village" className={labelCls}>
                మీ ఊరు{" "}
                <span className="font-normal text-[var(--dim)]">(కావాలంటేనే — ఖాళీగా వదిలేయవచ్చు)</span>
              </label>
              <input
                maxLength={80}
                id="farmer-village"
                placeholder="ఉదా: పెందుర్తి"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--text)]">
          ఏమి అమ్ముతున్నారు?
        </h2>
        {listings.map((draft, i) => (
          <div
            key={i}
            className="rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-base font-bold text-[var(--text)]">
                వస్తువు {i + 1}
              </span>
              {listings.length > 1 && (
                <button
                  type="button"
                  aria-label={`వస్తువు ${i + 1} తీసేయండి`}
                  onClick={() => setListings(listings.filter((_, j) => j !== i))}
                  className="rounded-full bg-[var(--surface-alt)] px-3 py-1 text-sm font-semibold text-[var(--terra)]"
                >
                  తీసేయండి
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
            + మరో వస్తువు చేర్చండి
          </button>
        )}
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-[#fdeceb] px-4 py-3 text-sm font-semibold text-[#8c2b12] dark:bg-[#3a1d16] dark:text-[#f2b8a2]">
          {error}
        </p>
      )}

      <div className="flex gap-3 pb-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-base font-bold text-[var(--text)]"
        >
          వద్దు
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={create.isPending}
          className="flex-1 rounded-full bg-[var(--turmeric)] px-5 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-md disabled:opacity-60"
        >
          {create.isPending ? "పెడుతోంది…" : "పెట్టండి — ఉచితం"}
        </button>
      </div>
      <p className="pb-2 text-center text-xs text-[var(--dim)]">
        కమిషన్ లేదు, మధ్యవర్తి లేదు. మీ నంబర్ కొనేవారికి కనిపిస్తుంది — వారు
        నేరుగా మీకే కాల్ చేస్తారు.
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
  const [draft, setDraft] = useState<ListingDraft>(emptyListing());
  const [error, setError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: async () =>
      addListing({ farmId, listing: listingPayload(draft) }),
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof Error ? e.message : "చేర్చడం కుదరలేదు. మళ్ళీ ప్రయత్నించండి."),
  });
  const submit = () => {
    setError(null);
    const err = listingError(draft);
    if (err) return setError(err);
    add.mutate();
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--dim)]">
        <strong className="text-[var(--text)]">{farmName}</strong> పొలానికి కొత్త వస్తువు
      </p>
      <ListingEditor draft={draft} onChange={setDraft} />
      {error && (
        <p role="alert" className="rounded-2xl bg-[#fdeceb] px-4 py-3 text-sm font-semibold text-[#8c2b12] dark:bg-[#3a1d16] dark:text-[#f2b8a2]">
          {error}
        </p>
      )}
      <div className="flex gap-3 pb-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-base font-bold text-[var(--text)]"
        >
          వద్దు
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={add.isPending}
          className="flex-1 rounded-full bg-[var(--turmeric)] px-5 py-3.5 text-base font-extrabold text-[#3a2a05] shadow-md disabled:opacity-60"
        >
          {add.isPending ? "చేరుస్తోంది…" : "ఈ వస్తువు చేర్చండి"}
        </button>
      </div>
    </div>
  );
}
