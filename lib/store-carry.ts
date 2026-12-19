import { appStoreUrl, type StoreSurface } from "@/lib/store-campaign"

/*
 * Funnel dissection (Devon, 18 Dec 2026, "Build 1, 2 and 4"): a diner who installs from a venue's page, or an owner who
 * installs from a claim page nobody prepared, should open the app on that venue, not on its home screen. The app opens
 * makanofficial.com/p/<placeId> on the venue's page (which has "Own this place? Claim it"), and lib/carry-link.ts
 * already carries a link through install. This only builds the link; it never reaches analytics.
 */

// lib/place-link.ts PLACE_ID_PATTERN, copied rather than imported: that module reads Firestore.
const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/

/** The venue's place link for the app, or undefined when the id is missing or not a Google Place ID. */
export function placeCarryLink(placeId: string | null | undefined): string | undefined {
  return placeId && PLACE_ID.test(placeId) ? `https://www.makanofficial.com/p/${placeId}` : undefined
}

/*
 * iPhone restore, part 2 (Devon, 19 Dec 2026, "Yes, all three (Rec.)", B2): on an iPhone, "+ Post a meal here" opens the
 * app on the venue when it is installed. The page is on www, and iOS keeps a link to its own domain in Safari, so the
 * button goes to the apex address (makanofficial.com), which the app's associated domains claim (/p/* in the AASA).
 * Without the app, Safari loads that address and the proxy sends it straight to the App Store (appLinkStoreUrl), tagged
 * with the button's campaign (lib/store-campaign.ts appStoreUrl), so the install is counted under that button. The
 * press still copies the venue link first, so the app's first-open Paste card can restore it after install.
 */
const APP_LINK_SURFACES = new Set<string>(["place-hero", "restaurant-qr", "place"] satisfies StoreSurface[])
const CARRY_LINK = /^https:\/\/www\.makanofficial\.com\/p\/([A-Za-z0-9_-]{10,200})$/
const APP_LINK_PATH = /^\/p\/[A-Za-z0-9_-]{10,200}$/

/** The venue's apex app link for an iPhone press, or undefined for any other link or surface. */
export function placeAppLink(carry: string | undefined, surface: string): string | undefined {
  const placeId = carry ? CARRY_LINK.exec(carry)?.[1] : undefined
  return placeId && APP_LINK_SURFACES.has(surface) ? `https://makanofficial.com/p/${placeId}?get=${surface}` : undefined
}

/**
 * Where the proxy sends an app link that reached the website because the app is not installed: the App Store, for
 * /p/<placeId>?get=<surface> only. Any other address, or any other `get`, is left to the site (undefined).
 */
export function appLinkStoreUrl(pathname: string, searchParams: URLSearchParams): string | undefined {
  const surface = searchParams.get("get")
  return APP_LINK_PATH.test(pathname) && surface !== null && APP_LINK_SURFACES.has(surface) ? appStoreUrl(surface as StoreSurface) : undefined
}
