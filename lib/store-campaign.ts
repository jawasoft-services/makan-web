import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/links"

/*
 * Google Play install attribution (Devon, 10 Dec 2026: "i want all analytics measured over all makan
 * assets"). Play reads utm_source, utm_medium and utm_campaign from the listing's `referrer` and reports
 * installs by campaign in Play Console. The medium is the button's place (its surface) and the campaign
 * the kind of page it sits on, both from this fixed list; nothing about the visitor is added. The app's
 * first-open handoff reads only an `l=` pair from the referrer (lib/carry-link.ts), so this changes nothing
 * there. App Store links carry the same campaign names as Apple's campaign token (appStoreUrl below).
 */
const STORE_CAMPAIGNS = {
  hero: "home", final: "home", "home-final": "home", "home-end": "home", proof: "home", "legacy-hero": "home", "legacy-final": "home",
  menu: "site", meal: "meal", place: "place", "place-maitred": "place", "place-hero": "place_hero", "places-hero": "places_hero", "standings-hero": "standings_hero", "place-tile": "place_tile", "place-link": "place", "restaurant-qr": "table_card",
  review: "blog", story: "story", "table-invite": "invite", "taste-invite": "taste", "email-verified": "verified",
  press: "press", places: "places", standings: "standings", manifesto: "manifesto", claim: "claim", "maitre-d": "maitre_d", share: "share", "app-redirect": "app",
  "switch-beli": "switch_beli", "switch-letterboxd": "switch_letterboxd", "switch-zomato": "switch_zomato",
} as const

export type StoreSurface = keyof typeof STORE_CAMPAIGNS

/** The campaign pairs of Play's referrer (before encoding) for a button's surface; an unlisted surface reads other. */
export function storeCampaign(surface: StoreSurface): string {
  const known = Object.hasOwn(STORE_CAMPAIGNS, surface)
  const medium = known ? surface : "other"
  const campaign = known ? STORE_CAMPAIGNS[surface] : "other"
  return `utm_source=web&utm_medium=${medium}&utm_campaign=${campaign}`
}

/** The Google Play listing tagged with where on the site its button sits. */
export function playStoreUrl(surface: StoreSurface): string {
  return `${GOOGLE_PLAY_URL}&referrer=${encodeURIComponent(storeCampaign(surface))}`
}

/*
 * App Store campaign links (Devon, 19 Dec 2026, "Yes, all three (Rec.)", part 3 C1): App Analytics reports impressions,
 * page views and first-time downloads per campaign token (ct), so every App Store button carries its page kind with the
 * same names as the Play campaigns above (Apple allows letters, digits and _ in a name of up to 30 characters). The
 * provider token (pt) is the team's fixed number from App Store Connect; it is public and appears in every campaign link.
 */
// CONFIG: paste the pt= number from the campaign link Devon creates in App Store Connect (Apps · Makan · Analytics ·
// Acquisition · Campaigns · +). Empty keeps every App Store link plain, exactly as before, so nothing is invented.
export const APP_STORE_PROVIDER_TOKEN = ""

/** The App Store listing tagged with where on the site its button sits, or the plain listing until the token is set. */
export function appStoreUrl(surface: StoreSurface): string {
  if (!/^\d+$/.test(APP_STORE_PROVIDER_TOKEN)) return APP_STORE_URL
  const campaign = Object.hasOwn(STORE_CAMPAIGNS, surface) ? STORE_CAMPAIGNS[surface] : "other"
  return `${APP_STORE_URL}?pt=${APP_STORE_PROVIDER_TOKEN}&ct=${campaign}&mt=8`
}
