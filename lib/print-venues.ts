import { WEBSITE_FIXTURES, fixturePrintVenues } from '@/lib/website-fixtures'
import { placeSlug, shortHash } from '@/lib/slug'
import type { DirectoryPlace } from '@/lib/aggregates/types'

/**
 * Restaurants with a printed Makan QR code (D-036, 22 Dec 2026). The code opens /places/<slug>?src=table, but a
 * restaurant with no public meal and no Maître d’ has no page there. An entry here gives it one, kept out of search,
 * so a printed code never opens "not found". Makan's own records replace the entry as soon as they exist.
 *
 * `dish` is the restaurant's own first dish, only when no diner has published one. The scan page labels it as the
 * restaurant's, and a diner's dish replaces it without an edit here. Add an entry only when the restaurant has agreed.
 */
export interface PrintVenue {
  /** The Google Place ID the app uses. The printed address is built from it, so never change it after printing. */
  placeId: string
  name: string
  city: string
  country: string
  address?: string
  dish?: string
}

const PRINT_VENUES: PrintVenue[] = []

const venues = () => WEBSITE_FIXTURES ? fixturePrintVenues : PRINT_VENUES
const slugOf = (venue: PrintVenue) => placeSlug(venue.name, venue.placeId)

export const getPrintVenue = (placeId: string) => venues().find((v) => v.placeId === placeId) ?? null
export const getPrintVenueByHash = (hash: string) => venues().find((v) => shortHash(v.placeId) === hash) ?? null

/** The page of a restaurant Makan has no records for yet: its name and address, nothing claimed about its food. */
export function printVenuePlace(placeId: string): DirectoryPlace | null {
  const venue = getPrintVenue(placeId)
  return venue && {
    placeId, slug: slugOf(venue), hash: shortHash(placeId), name: venue.name, where: { city: venue.city, country: venue.country },
    address: venue.address ?? '', lat: null, lng: null, cuisine: [], since: null, meals: [], publicMealCount: 0,
    indexable: false, claimed: false,
  }
}
