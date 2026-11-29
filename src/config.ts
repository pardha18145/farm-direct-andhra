// Central pilot configuration — ONE place to rename / rebrand / move domain.
// The app is now a static site (GitHub Pages at farm.vertonow.in): the
// browser talks directly to Supabase, so this file is the ONLY place
// holding the app name, Supabase project and bucket — renaming the pilot
// or moving domain touches just this file.
export const APP_CONFIG = {
  /** Pilot display name. Renaming the product = changing this one line. */
  appName: "Farm Direct Andhra",
  /** Supabase project (pilot, Mumbai / ap-south-1, Free tier). */
  supabaseUrl: "https://mohyqghhnaujjgsjkmtg.supabase.co",
  /** Publishable (anon) key — safe for frontend use. Never the service_role key. */
  supabaseAnonKey: "sb_publishable_Eoo1hGa182G6h_d6CEuMIg_BeiU4s4-",
  /** Public storage bucket for farm / produce photos. */
  photoBucket: "farm-photos",
} as const;

/** Public URL for a photo already in the farm-photos bucket. */
export function supabasePhotoUrl(path: string): string {
  return `${APP_CONFIG.supabaseUrl}/storage/v1/object/public/${APP_CONFIG.photoBucket}/${path}`;
}
