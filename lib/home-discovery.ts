import type { MaitredDirectoryState, PlaceIndexEntry, StandingRow } from './aggregates/types'
import { wallDish } from './dish-wall'

// Mirror /places eligibility. A comparison can make a venue discoverable,
// but ONLY a currently published Maître d’ order supplies a dish.
export function homeDiscovery(
  places: PlaceIndexEntry[],
  standings: StandingRow[],
  directory: MaitredDirectoryState,
) {
  const eligible = new Set(standings.filter(row => row.matchups > 0).map(row => row.placeId))
  const orders = new Map<string, string>()
  if (directory.status === 'ready') {
    for (const venue of directory.venues) {
      const dish = venue.notes.always.trim()
      // Use the wall's food gate without truncating a multi-dish order.
      if (wallDish({ dish, caption: '' })) orders.set(venue.placeId, dish)
    }
  }
  return places.filter(place => place.indexable || eligible.has(place.placeId))
    .map(({ slug, name, city, placeId }) => ({ slug, name, city: city ?? '', dish: orders.get(placeId) ?? '' }))
    .sort((a, b) => Number(Boolean(b.dish)) - Number(Boolean(a.dish)))
}
