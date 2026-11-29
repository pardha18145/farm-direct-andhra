// Standalone-export replacement for the Muse artifact's build-time
// `actionFields` macro (@hatch/space-sdk/fields), which only exists
// inside the Muse shell. The attribute values below mirror the Zod
// request schemas in the artifact's server/src/actions.ts exactly —
// they only stamp native input attributes (maxLength, minLength, min,
// max, step, required, type); all data still flows through the direct
// Supabase client in supabaseApi.ts, never through server actions.
//
// Schema sources (server/src/actions.ts):
//   listListings.search            z.string().trim().max(80).default("")
//   createFarm.farmerName          z.string().trim().min(1).max(80)
//   createFarm.phone               z.string().trim().min(10).max(15)
//   createFarm.village             z.string().trim().max(80).default("")
//   addListing.listing.productEn   z.string().trim().min(1).max(60)
//   addListing.listing.priceInr    z.number().int().min(1).max(1_000_000)
export const FIELDS = {
  listListings: {
    search: { maxLength: 80 },
  },
  createFarm: {
    farmerName: { maxLength: 80, required: true },
    phone: { minLength: 10, maxLength: 15, required: true },
    village: { maxLength: 80 },
  },
  addListing: {
    listing: {
      productEn: { maxLength: 60, required: true },
      priceInr: {
        type: "number",
        min: 1,
        max: 1_000_000,
        step: 1,
        required: true,
      },
    },
  },
} as const;
