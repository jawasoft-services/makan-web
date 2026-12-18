import { GOOGLE_PLAY_URL } from "@/lib/links"

/*
 * Google Play install attribution (Devon, 10 Dec 2026: "i want all analytics measured over all makan
 * assets"). Play reads utm_source, utm_medium and utm_campaign from the listing's `referrer` and reports
 * installs by campaign in Play Console. The medium is the button's place (its surface) and the campaign
 * the kind of page it sits on, both from this fixed list; nothing about the visitor is added. The app's
 * first-open handoff reads only an `l=` pair from the referrer (lib/carry-link.ts), so this changes nothing
 * there. App Store links stay as they are: Apple's campaign links need a provider token from App Store
 * Connect, and none is invented here.
 */
const STORE_CAMPAIGNS = {
  hero: "home", final: "home", "home-final": "home", "home-end": "home", proof: "home", "legacy-hero": "home", "legacy-final": "home",
  menu: "site", meal: "meal", place: "place", "place-maitred": "place", "place-hero": "place_hero", "places-hero": "places_hero", "standings-hero": "standings_hero", "place-tile": "place_tile", "place-link": "place", "restaurant-qr": "table_card",
  review: "blog", story: "story", "table-invite": "invite", "taste-invite": "taste", "email-verified": "verified",
  press: "press", places: "places", standings: "standings", manifesto: "manifesto", claim: "claim", "maitre-d": "maitre_d", share: "share", "app-redirect": "app",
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
