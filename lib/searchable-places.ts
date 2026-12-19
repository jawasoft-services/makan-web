import 'server-only'
import type { PlaceIndexEntry } from '@/lib/aggregates/types'
import { getVerifiedMaitredSource } from '@/lib/aggregates/maitred'
import { getDb } from '@/lib/firebase-admin'
import { restaurantEvidence } from '@/lib/restaurant-search'
import { WEBSITE_FIXTURES, fixtureMaitred } from '@/lib/website-fixtures'

// getPlaceIndex already verifies current holders via this cached source. Lists need no
// photo lookup, full-directory rebuild or per-restaurant document reads.
async function currentRegulars() {
  if (WEBSITE_FIXTURES) return fixtureMaitred()?.venues ?? []
  try {
    const db = getDb()
    if (!db) return []
    const source = await getVerifiedMaitredSource(db)
    return source.status === 'ready' ? source.holders : []
  } catch {
    // Preserve independent review, photo and matchup evidence on a verification failure.
    console.error('searchable-places: public picks unavailable.')
    return []
  }
}

/** Intersect with the public index. A pick cannot restore a removed venue or an old slug. */
export async function searchablePlaces(places: PlaceIndexEntry[], matchupIds: ReadonlySet<string>) {
  if (!places.length) return []
  const regulars = new Map((await currentRegulars()).map(venue => [venue.placeId, venue] as const))
  return places.filter(place => restaurantEvidence(place, matchupIds.has(place.placeId), regulars.get(place.placeId)).indexable)
}
