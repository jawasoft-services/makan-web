import 'server-only'
import { unstable_cache } from 'next/cache'
import { getDb } from '@/lib/firebase-admin'
import { WEBSITE_FIXTURES, fixtureDishMembership, fixtureMeal } from '@/lib/website-fixtures'

/**
 * RM20616 D2 (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"): which of a venue's public meals shows the Maître d’'s pick,
 * for the link card (app/[locale]/places/[slug]/opengraph-image.tsx) and, for the Makan pick too, the page's own card.
 *
 * Devon's 24 Nov rule for cards: a photo shows the dish the card names, or there is no photo. So a meal counts only when
 * the server's dish link for it (dishMemberships/{mealId}, as the meal page and the home wall read it) is bound to this
 * venue and to the meal's own author, is not being retracted, is not a drink, and names the pick. A caption that merely
 * mentions the dish is never enough. With no such meal the card keeps its crown side.
 *
 * Only the page's own meals are candidates (place.meals: at most six, newest first, already public), so the card never
 * shows a photo the page does not.
 *
 * Reads, only for a venue with a pick and only when the card is drawn (the CDN keeps it for the pick snapshot's age):
 * the links of the page's meals in one batch (at most 6), then the authors of the meals whose link names the pick (usually 1).
 *
 * ponytail: a pick photographed only in meals older than the page's newest six falls back to the crown side. Upgrade
 * to a dishMemberships query by the pick's dish id if that turns out to be common.
 */

const LINK_FIELDS = ['uid', 'placeId', 'name', 'retracting', 'dishIsDrink']

/** Two dish names as the same dish: case, accents' composed form, spacing and punctuation do not count. */
export function sameDish(a: unknown, b: unknown): boolean {
  const key = (s: unknown) => typeof s === 'string' ? s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : ''
  const left = key(a)
  return left.length > 0 && left === key(b)
}

type Link = Record<string, unknown> | null | undefined

/** Whether `link` is a live, venue-bound, non-drink link to the pick (the author is checked separately). */
export function linkShowsPick(link: Link, placeId: string, pick: string): boolean {
  return Boolean(link) && link!.retracting !== true && link!.dishIsDrink !== true
    && link!.placeId === placeId && typeof link!.uid === 'string' && sameDish(link!.name, pick)
}

const authorOf = (meal: Record<string, unknown> | null | undefined) => {
  const uid = meal?.userID ?? meal?.uid
  return typeof uid === 'string' ? uid : ''
}

/** The id of the newest page meal that shows `pick`, or null. Any read failure is null: the card falls back, never breaks. */
export async function pickMealId(place: { placeId: string; meals: readonly { id: string }[] }, pick: string): Promise<string | null> {
  const ids = place.meals.map((m) => m.id).filter((id) => typeof id === 'string' && id && !id.includes('/'))
  if (!ids.length || !pick.trim()) return null
  try {
    if (WEBSITE_FIXTURES) {
      return ids.find((id) => {
        const link = fixtureDishMembership(id)
        return linkShowsPick(link, place.placeId, pick) && authorOf(fixtureMeal(id)) === link!.uid
      }) ?? null
    }
    const db = getDb()
    if (!db) return null
    const links = await db.getAll(...ids.map((id) => db.doc(`dishMemberships/${id}`)), { fieldMask: LINK_FIELDS })
    const matches = ids.flatMap((id, i) => linkShowsPick(links[i].data(), place.placeId, pick) ? [i] : [])
    if (!matches.length) return null
    const meals = await db.getAll(...matches.map((i) => db.doc(`meals/${ids[i]}`)), { fieldMask: ['userID', 'uid'] })
    const found = matches.find((i, k) => authorOf(meals[k].data()) === links[i].data()?.uid)
    return found === undefined ? null : ids[found]
  } catch {
    return null
  }
}

/**
 * The same answer for the place page's card (Devon, 22 Dec 2026: the photo shows the named dish, or there is no photo).
 * The page is rebuilt up to once a minute while people read it, so the reads above are kept for five minutes per dish and
 * set of meals. A withdrawn meal leaves `place.meals`, which changes the key, so its photo goes with it at once.
 */
export async function dishPhotoMealId(place: { placeId: string; meals: readonly { id: string }[] }, dish: string): Promise<string | null> {
  if (!place.meals.length) return null
  if (WEBSITE_FIXTURES) return pickMealId(place, dish)
  const ids = place.meals.map((m) => m.id)
  return unstable_cache(() => pickMealId({ placeId: place.placeId, meals: ids.map((id) => ({ id })) }, dish), ['place-dish-photo-v1', place.placeId, dish, ...ids], { revalidate: 300 })()
}
