import type { MaitredNotes, PlaceIndexEntry } from '@/lib/aggregates/types'
import { getReviewForPlace } from '@/lib/reviews'

/** A public order is evidence in its own right. A title without a published dish is not.
 * Never infer a recommendation from a meal caption, a standing or an unpublished note. */
export function restaurantEvidence(place: Pick<PlaceIndexEntry, 'indexable' | 'slug'>, hasMatchup: boolean, regular?: { notes: MaitredNotes }) {
  const pick = regular?.notes.always.trim() || ''
  const review = getReviewForPlace(place.slug)
  const hasAnswer = Boolean(pick || review)
  return { pick, review, hasAnswer, indexable: place.indexable || hasMatchup || hasAnswer }
}
