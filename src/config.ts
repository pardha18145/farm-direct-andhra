// Central pilot configuration — ONE place to rename / rebrand / move domain.
// The app is now a static site (GitHub Pages at farm.vertonow.in): the
// browser talks directly to Supabase, so this file is the ONLY place
// holding the app name, Supabase project and bucket — renaming the pilot
// or moving domain touches just this file.
export const APP_CONFIG = {
  /** Pilot display name. Renaming the product = changing this one line. */
  appName: "Farm Direct Andhra",
  /** Public site URL — used in share messages so farmers can forward a link. */
  siteUrl: "https://farm.vertonow.in",
  /** Supabase project (pilot, Mumbai / ap-south-1, Free tier). */
  supabaseUrl: "https://mohyqghhnaujjgsjkmtg.supabase.co",
  /** Publishable (anon) key — safe for frontend use. Never the service_role key. */
  supabaseAnonKey: "sb_publishable_Eoo1hGa182G6h_d6CEuMIg_BeiU4s4-",
  /** Public storage bucket for farm / produce photos. */
  photoBucket: "farm-photos",
  /**
   * WhatsApp number that RECEIVES farmer posts via the
   * "WhatsApp లో పోస్ట్ చేయండి" button (Step 1 — manual WhatsApp posting)
   * and the per-listing "Sold out" / "Back on stock" requests (the admin
   * verifies the sender's number against the farm's phone, then updates
   * Supabase by hand — the app itself never changes a listing).
   *
   * Set by Pardha (2026-11-29): +91 9642712956, in international format
   * WITHOUT "+" or spaces. This is the ONLY place the number lives —
   * every WhatsApp-post / stock-request button reads it from here.
   */
  whatsappPostingNumber: "919642712956",
  /**
   * Owner-code SECRET WORD — deliberately basic obfuscation, not
   * encryption (Pardha's call, 2026-11-29). The app XOR-scrambles
   * "farm phone|listing ID" with this word and base64s it, producing
   * the "ID:" line in the sold-out WhatsApp message (the scrambled code
   * serves as the listing's ID there): it just
   * looks like a random ID, so a casual reader doesn't see a phone
   * number. The admin types this same word into the hidden decoder
   * (#/admin/decode) to unscramble a code and compare the phone with
   * the WhatsApp sender. The word ships in the app by design — it is
   * NOT real security, and the sender-number comparison is the actual
   * check. (Replaces the old RSA-2048 public key; the RSA private key
   * from that setup is obsolete and can be thrown away.)
   */
  ownerCodeSecret: "rythu",
} as const;

/** The exact pre-filled message for WhatsApp posting (Step 1), per language. */
export const WHATSAPP_POST_MESSAGE =
  "నమస్తే, నా పంట అమ్మాలి\nపంట:\nధర (₹/కిలో):\nఊరు:\nఫోటో కూడా పంపుతున్నాను";

export const WHATSAPP_POST_MESSAGE_EN =
  "Hello, I want to sell my crop\nCrop:\nPrice (₹/kg):\nVillage:\nI'm sending a photo too";

/**
 * Link for the WhatsApp posting button: opens WhatsApp with the
 * pre-filled message IN THE CURRENT INTERFACE LANGUAGE, addressed to
 * APP_CONFIG.whatsappPostingNumber when one has been set there.
 */
export function whatsappPostUrl(lang: "te" | "en" = "te"): string {
  const number = APP_CONFIG.whatsappPostingNumber.replace(/\D/g, "");
  const text = encodeURIComponent(
    lang === "en" ? WHATSAPP_POST_MESSAGE_EN : WHATSAPP_POST_MESSAGE,
  );
  return number
    ? `https://wa.me/${number}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

/** Public URL for a photo already in the farm-photos bucket. */
export function supabasePhotoUrl(path: string): string {
  return `${APP_CONFIG.supabaseUrl}/storage/v1/object/public/${APP_CONFIG.photoBucket}/${path}`;
}
