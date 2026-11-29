import { useCallback, useEffect, useState } from "react";
import { unitPer, productEmoji, timeAgo, type Unit } from "./data";
import { useLang } from "./i18n";
import type { Listing } from "./supabaseApi";

export type StoryListing = Listing;
export type StoryFarm = StoryListing["farm"];

/** One farm's story: its listings are the slides, newest first. */
export interface FarmStory {
  farm: StoryFarm;
  listings: StoryListing[];
  /** Best photo for the avatar: farm photo, else first listing photo. */
  photo: string | null;
  /** createdAt of the farm's newest listing (ISO instant). */
  latestAt: string;
  /** Village/district label, or "ఆంధ్రప్రదేశ్" for GPS-only farms. */
  place: string;
  hot: boolean;
  allOut: boolean;
}

const SLIDE_MS = 5000;

/**
 * Full-screen farm story viewer, Snapchat-style: the tapped farm's
 * listings play as slides (5s each, animated progress bars on top),
 * then it rolls into the next farm's story. Tap left/right to move,
 * hold to pause, ✕ or the end of the last story closes it.
 */
export function StoryViewer({
  stories,
  startFarmId,
  onClose,
  onOpenFarm,
  onViewed,
}: {
  stories: FarmStory[];
  startFarmId: string;
  onClose: () => void;
  onOpenFarm: (farmId: string) => void;
  onViewed: (farmId: string) => void;
}) {
  const { lang, L } = useLang();
  const [farmIdx, setFarmIdx] = useState(() => {
    const i = stories.findIndex((s) => s.farm.id === startFarmId);
    return i >= 0 ? i : 0;
  });
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const story = stories[farmIdx];

  useEffect(() => {
    if (story) onViewed(story.farm.id);
  }, [story, onViewed]);

  const goNext = useCallback(() => {
    if (!story) return;
    if (slideIdx < story.listings.length - 1) {
      setSlideIdx(slideIdx + 1);
    } else if (farmIdx < stories.length - 1) {
      setFarmIdx(farmIdx + 1);
      setSlideIdx(0);
    } else {
      onClose();
    }
  }, [story, slideIdx, farmIdx, stories.length, onClose]);

  const goPrev = useCallback(() => {
    if (slideIdx > 0) {
      setSlideIdx(slideIdx - 1);
    } else if (farmIdx > 0) {
      const prev = stories[farmIdx - 1];
      setFarmIdx(farmIdx - 1);
      setSlideIdx(prev ? prev.listings.length - 1 : 0);
    }
  }, [slideIdx, farmIdx, stories]);

  useEffect(() => {
    if (paused || !story) return;
    const t = setTimeout(goNext, SLIDE_MS);
    return () => clearTimeout(t);
  }, [goNext, paused, story]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onClose]);

  if (!story) return null;
  const listing = story.listings[slideIdx] ?? story.listings[0];
  if (!listing) return null;
  const farm = story.farm;
  const photo = listing.photoUrl ?? story.photo;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#22402a]"
      role="dialog"
      aria-modal="true"
      aria-label={L(`${farm.farmerName} పొలం కథ`, `${farm.farmerName}'s farm story`)}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerLeave={() => setPaused(false)}
    >
      {/* Slide photo (or a big crop-emoji scene when the farmer posted none) */}
      {photo ? (
        <img
          key={listing.id}
          src={photo}
          alt={L(
            `${farm.farmerName} పొలంలో ${listing.productTe ?? listing.productEn}`,
            `${listing.productEn} at ${farm.farmerName}'s farm`,
          )}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#3f6212] via-[#365314] to-[#1a2e05]">
          <span aria-hidden className="text-[11rem] leading-none">
            {productEmoji(listing.productEn)}
          </span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0f2c18]/70 via-transparent to-[#0f2c18]/85" />

      {/* Tap zones: left = previous slide, right = next slide */}
      <button
        type="button"
        aria-label={L("మునుపటి కథ", "Previous story")}
        onClick={goPrev}
        className="absolute left-0 top-0 z-10 h-full w-1/3 cursor-default"
      />
      <button
        type="button"
        aria-label={L("తదుపరి కథ", "Next story")}
        onClick={goNext}
        className="absolute right-0 top-0 z-10 h-full w-1/3 cursor-default"
      />

      {/* Progress bars + close */}
      <div className="absolute inset-x-0 top-0 z-20 px-3 pt-[max(0.6rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={L("కథ మూసివేయండి", "Close the story")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.6)]"
          >
            ✕
          </button>
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {story.listings.map((l, i) => (
              <div
                key={l.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/35"
              >
                {i < slideIdx && <div className="h-full w-full bg-white" />}
                {i === slideIdx && (
                  <div
                    key={`${farmIdx}-${slideIdx}`}
                    className="story-progress h-full bg-white"
                    style={{
                      animationPlayState: paused ? "paused" : "running",
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Farmer header: gradient-ring avatar, name, place • time ago */}
        <button
          type="button"
          onClick={() => onOpenFarm(farm.id)}
          aria-label={L(
            `${farm.farmerName} పొలం పేజీ తెరవండి`,
            `Open ${farm.farmerName}'s farm page`,
          )}
          className="mt-3 flex items-center gap-2.5 text-left"
        >
          <span className="story-ring block shrink-0">
            <span className="block rounded-full bg-white p-[2px]">
              {story.photo ? (
                <img
                  src={story.photo}
                  alt=""
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <span className="font-display flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-lg font-bold text-white">
                  {farm.farmerName.charAt(0)}
                </span>
              )}
            </span>
          </span>
          <span className="min-w-0">
            <span className="font-display block truncate text-lg font-extrabold leading-tight text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.55)]">
              {L(`రైతు: ${farm.farmerName}`, `Farmer: ${farm.farmerName}`)}
              {farm.verified ? (
                <span
                  className="ml-1.5 inline-flex align-[-2px]"
                  role="img"
                  aria-label={L("ధృవీకరించిన రైతు", "Verified farmer")}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" fill="#1d9e42" />
                    <path d="M8 12.5l2.6 2.6L16.5 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              ) : null}
            </span>
            <span className="block truncate text-sm font-semibold text-white/85 [text-shadow:0_1px_6px_rgb(0_0_0/0.55)]">
              {story.place} • {timeAgo(listing.createdAt, lang)}
            </span>
          </span>
        </button>
      </div>

      {/* Bottom: price pill + big call button */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {listing.soldOut ? (
          <p className="mb-2.5 w-fit rounded-full bg-[#8c2b12] px-3.5 py-1.5 text-sm font-bold text-white">
            {L("ఇది అయిపోయింది", "This one is sold out")}
          </p>
        ) : listing.availableToday ? (
          <p className="mb-2.5 w-fit rounded-full bg-[#d9f6e2] px-3.5 py-1.5 text-sm font-bold text-[#0d6e2e]">
            {L("● ఈరోజు అందుబాటులో ఉంది", "● Available today")}
          </p>
        ) : null}
        <div className="flex items-stretch gap-2.5">
          <div className="flex items-center gap-1.5 rounded-full bg-[#14532d]/90 px-4 py-3 text-base font-extrabold text-white backdrop-blur-sm">
            <span>
              ₹{listing.priceInr.toLocaleString("en-IN")}/
              {unitPer(listing.unit as Unit, lang)}
            </span>
            <span aria-hidden>{productEmoji(listing.productEn)}</span>
            <span className="max-w-[7.5rem] truncate">
              {lang === "en"
                ? listing.productEn
                : (listing.productTe ?? listing.productEn)}
            </span>
          </div>
          <a
            href={`tel:+91${farm.phone}`}
            aria-label={L(`${farm.farmerName} కు కాల్ చేయండి`, `Call ${farm.farmerName}`)}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-3 text-lg font-extrabold text-white shadow-[0_10px_26px_rgb(0_0_0/0.4)]"
          >
            {L("📞 కాల్ చేయండి", "📞 Call")}
          </a>
        </div>
      </div>
    </div>
  );
}
