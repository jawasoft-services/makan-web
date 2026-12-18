import 'server-only'
import { unstable_cache } from 'next/cache'
import type { Firestore } from 'firebase-admin/firestore'
import { getDb } from '@/lib/firebase-admin'
import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { isPublicMeal, PUBLIC_MEAL_FIELDS } from '@/lib/public-meal'
import { DELIVERY_VENUE, photoAllowed } from '@/lib/dish-wall'
import { getDishWall, loadAuthors } from '@/lib/dish-wall-data'
import { canUsePinPhoto } from '@/lib/home-meals'
import { storagePhoto } from '@/lib/public-profile-data'
import { MEAL_PHOTO_ID } from '@/lib/photo'
import osmTable from '@/lib/meal-map-osm.json'
import { excludesPublicVenue } from '@/lib/public-venue-filter'
import { venueName } from '@/lib/venue-name'

/**
 * The homepage's Apple Maps phone (Devon, 16 Dec 2026: "all our meals shown on the map accurately linked to their
 * respective venues", then "what if london is only accurate, then the rest of all the meals are dotted randomly in
 * areas that makan operate ... we can use open source data to find venue addresses" and "change the dot to a meal
 * pin like it is in the app"). One pin per venue, carrying how many of its meals may appear on a public page and
 * the meal photo the pin shows.
 *
 * Meals: only those that pass every public-page gate the dish wall uses (isPublicMeal, a venue tag, not a delivery
 * app, an author who may appear). Private, friends-only, deleted, draft and moderated meals never count. The pin's
 * photo is the venue's newest of those that may stand without words (photoAllowed: no pork, no drinks), and never
 * one the page's dish wall already shows, so a photo appears once on the page. No such photo: the plain Makan pin.
 *
 * Positions, best first, and never a Google coordinate on the map (Google's terms forbid showing Places content on a
 * non-Google map):
 *   1. a public `centroid` Makan owns (`first_party`, the median of diners' fixes, or `verified_operator`): named;
 *   2. the venue's OpenStreetMap position (lib/meal-map-osm.json, London only, matched offline by name within 200 m):
 *      named, with OpenStreetMap's credit on the map;
 *   3. a London venue OpenStreetMap does not list: a random OpenStreetMap food place in its ~1 km cell (the same
 *      file's `spots`), so the pin sits on a street and never in the Thames. Unnamed: the pin claims no address;
 *   4. otherwise a random point, fixed per venue, in a cell of the map: about 1 km across in London, about 5 km
 *      elsewhere (under a pixel at every zoom the phone shows outside London). Unnamed.
 * For 3 and 4 the venue's stored position is read only to choose the cell (offline for 3) and is never sent.
 */

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const OWN_SOURCES = new Set(['first_party', 'verified_operator'])
const VENUE_FIELDS = ['centroid', 'latitude', 'longitude', 'displayName', 'locationName', 'state', 'isTestVenue', 'canonicalPlaceId', 'replacedByCanonicalPlaceId']
const OSM = osmTable.positions as Record<string, number[]>
const SPOTS = osmTable.spots as Record<string, number[]>

/** [latitude, longitude, public meals, name ('' for a pin placed at random), photo meal id ('' for the plain pin)]. */
export type MapVenue = [number, number, number, string, string]
export type MealMap = { venues: MapVenue[]; meals: number; builtAt: string }

const round5 = (n: number) => Math.round(n * 1e5) / 1e5
const valid = (lat: unknown, lng: unknown): lat is number =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/** A Makan-owned public position, or null (any Google-derived or malformed centroid). */
export function ownPosition(centroid: unknown): [number, number] | null {
  if (!centroid || typeof centroid !== 'object') return null
  const c = centroid as { latitude?: unknown; longitude?: unknown; provenance?: { source?: unknown } }
  if (!OWN_SOURCES.has(str(c.provenance?.source))) return null
  const { latitude: lat, longitude: lng } = c
  if (!valid(lat, lng)) return null
  return [round5(lat), round5(lng as number)]
}

const LONDON = { south: 51.28, north: 51.70, west: -0.51, east: 0.34 }
const LONDON_CELL = 0.01, WORLD_CELL = 0.05

/** Two numbers in [0, 1) fixed by the venue id (FNV-1a), so a venue keeps its spot from day to day. */
function seeded(id: string): [number, number] {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  const a = (h >>> 0) / 2 ** 32
  h = Math.imul(h ^ 0x9e3779b9, 0x01000193)
  return [a, (h >>> 0) / 2 ** 32]
}

/** A random point, fixed per venue, in the map cell that holds `lat, lng`; only the cell depends on them. */
export function cellPoint(id: string, lat: number, lng: number): [number, number] {
  const london = lat > LONDON.south && lat < LONDON.north && lng > LONDON.west && lng < LONDON.east
  const size = london ? LONDON_CELL : WORLD_CELL
  const [u, v] = seeded(id)
  return [round5((Math.floor(lat / size) + u) * size), round5((Math.floor(lng / size) + v) * size)]
}

/** Where a venue's pin goes and whether it may carry the venue's name; null when the venue has no position at all. */
export function mapPosition(id: string, venue: Record<string, unknown>): { at: [number, number]; named: boolean } | null {
  const own = ownPosition(venue.centroid)
  if (own) return { at: own, named: true }
  const osm = Object.hasOwn(OSM, id) ? OSM[id] : undefined
  if (osm?.length === 2) return { at: [osm[0], osm[1]], named: true }
  const spot = Object.hasOwn(SPOTS, id) ? SPOTS[id] : undefined
  if (spot?.length === 2) return { at: [spot[0], spot[1]], named: false }
  const c = venue.centroid as { latitude?: unknown; longitude?: unknown } | undefined
  const lat = c?.latitude ?? venue.latitude, lng = c?.longitude ?? venue.longitude
  return valid(lat, lng) ? { at: cellPoint(id, lat, lng as number), named: false } : null
}

async function readMealMap(db: Firestore): Promise<MealMap> {
  // One equality filter: no composite index. About one read per public meal, plus three per author and one per
  // venue, once a day. The dish wall comes from its own daily cache: no extra reads.
  const [snap, wall] = await Promise.all([
    db.collection('meals').where('isPublic', '==', true)
      .select(...PUBLIC_MEAL_FIELDS, 'placeProviderId', 'locationName', 'userID', 'uid', 'imageURL', 'caption', 'mealType', 'createdAt').get(),
    getDishWall(),
  ])
  const onWall = new Set(wall ? [...wall.previews, ...wall.wall].map((m) => m.id) : [])
  const meals = snap.docs.map((doc) => ({ id: doc.id, d: doc.data() })).filter(({ id, d }) =>
    !id.includes('/') && isPublicMeal(d) && str(d.placeProviderId) && !str(d.placeProviderId).includes('/')
    && !DELIVERY_VENUE.test(str(d.locationName)) && (str(d.userID) || str(d.uid)))
  const authors = await loadAuthors(db, meals.map(({ d }) => str(d.userID) || str(d.uid)))
  const counts = new Map<string, number>()
  const photos = new Map<string, { id: string; at: number }>()
  for (const { id, d } of meals) {
    if (!authors.get(str(d.userID) || str(d.uid))?.mayAppear) continue
    const place = str(d.placeProviderId)
    counts.set(place, (counts.get(place) ?? 0) + 1)
    if (onWall.has(id) || !canUsePinPhoto(id) || !MEAL_PHOTO_ID.test(id) || !storagePhoto(d.imageURL)) continue
    if (!photoAllowed({ caption: str(d.caption), mealType: str(d.mealType) })) continue
    const at = typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : 0
    if (at >= (photos.get(place)?.at ?? -1)) photos.set(place, { id, at })
  }
  const ids = [...counts.keys()]
  const venues: MapVenue[] = []
  let total = 0
  for (let i = 0; i < ids.length; i += 100) {
    const docs = await db.getAll(...ids.slice(i, i + 100).map((id) => db.collection('restaurants').doc(id)), { fieldMask: VENUE_FIELDS })
    for (const doc of docs) {
      const v = doc.data()
      if (!v || excludesPublicVenue(v, doc.id)) continue
      const pos = mapPosition(doc.id, v)
      if (!pos) continue
      const n = counts.get(doc.id) ?? 0
      const name = pos.named ? venueName(str(v.displayName) || str(v.locationName)).slice(0, 60) : ''
      venues.push([pos.at[0], pos.at[1], n, name, photos.get(doc.id)?.id ?? ''])
      total += n
    }
  }
  return { venues, meals: total, builtAt: new Date().toISOString() }
}

// Fixture lane: three made-up London pins, never real coverage.
const FIXTURE_MAP: MealMap = {
  venues: [[51.5149, -0.1636, 12, 'Fixture Kitchen', ''], [51.5131, -0.1318, 4, 'Fixture Cafe', ''], [51.5236, -0.0754, 7, 'Fixture Grill', ''],
    [-8.6512, 115.1543, 3, '', '']],
  meals: 23, builtAt: '2026-11-06T12:00:00.000Z',
}

// Refreshed once a day, like the dish wall. A failed read throws inside the cache, so it is not kept.
const getCachedMealMap = unstable_cache(async () => {
  const db = getDb()
  if (!db) throw new Error('No database.')
  return readMealMap(db)
}, ['makan-meal-map', 'v4'], { revalidate: 86400 })

const RETRY_MS = 10 * 60 * 1000
let failedAt = 0

/** Null on failure; the page then keeps its drawn map. */
export async function getMealMap(): Promise<MealMap | null> {
  if (WEBSITE_FIXTURES) return FIXTURE_MAP
  if (failedAt && Date.now() - failedAt < RETRY_MS) return null
  try { const map = await getCachedMealMap(); failedAt = 0; return map }
  catch (error) {
    failedAt = Date.now()
    console.error('meal-map: read failed; keeping the drawn map.', error instanceof Error ? error.message : error)
    return null
  }
}
