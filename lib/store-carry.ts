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
