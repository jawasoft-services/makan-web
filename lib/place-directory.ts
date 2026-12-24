import { WEBSITE_FIXTURES, fixtureDirectory, fixturePlaceIndex } from '@/lib/website-fixtures'
import 'server-only'
import { unstable_cache } from 'next/cache'
import { getDb } from '@/lib/firebase-admin'
import { getPublicVenues, getExcludedPublicVenueIds, type PublicVenue } from '@/lib/public-venues'
import { getEatStandings } from '@/lib/eat-standings'
import { placeSlug, shortHash } from '@/lib/slug'
import { computePlaceDirectoryForPlace, indexOf } from '@/lib/aggregates/compute'
import { getVerifiedMaitredSource } from '@/lib/aggregates/maitred'
import { perRun } from '@/lib/aggregates/live'
import { readPlace, readPlaceIndex, readPlaces } from '@/lib/aggregates/store'
import { pagePlace, withPageMeals, type DirectoryPlace as StoredPlace, type PageMeal, type PagePlace, type PlaceIndexEntry } from '@/lib/aggregates/types'

export { INDEX_MIN_MEALS } from '@/lib/aggregates/types'
export type { PlaceIndexEntry } from '@/lib/aggregates/types'
/**
 * Website photo protection (Devon, 2 Dec 2026): what pages are handed. Six meals at most per place, and no file
 * address on any of them: a page names a photo by its meal id (lib/photo.ts). The stored shape, with addresses,
 * stays inside this module and the photo route's lookup (`getPlaceDirectoryWithSources`).
 */
export type DirectoryMeal = PageMeal
export type DirectoryPlace = PagePlace


/**
 * Every restaurant on Makan that has public meals, as the app's place screen
 * would show it. Read from the aggregate documents the hourly Firebase Scheduler job writes:
 * a small sharded index for lists, and one document per place for a page. The index and the
 * directory are read once per cron run per server (lib/aggregates/live.ts). Only the cron
 * scans (lib/aggregates/compute.ts); a missed cron keeps the stored aggregate (logged), and
 * single-place reads never scan.
 */

/** The small index: slug, name, city, indexable, meal count, for every place. One or two reads per cron run. */
async function getCachedPlaceIndex(): Promise<PlaceIndexEntry[]> {
  if (WEBSITE_FIXTURES) return fixturePlaceIndex()
  const db = getDb()
  if (!db) throw new Error('Place directory database unavailable.')
  return perRun(db, 'placeIndex', async () => {
    const index = await readPlaceIndex(db)
    if (!index) throw new Error('Place index aggregate missing.')
    return index
  })
}

/** Cache venue content separately from the five-minute holder eligibility check. */
const getCachedSupplementalPlace = unstable_cache(async (placeId: string): Promise<StoredPlace> => {
  const db = getDb()
  if (!db) throw new Error('Place directory database unavailable.')
  return await readPlace(db, placeId) ?? computePlaceDirectoryForPlace(db, placeId)
}, ['makan-public-place', 'v2-counts'], { revalidate: 3600 })
const pendingPlaces = new Map<string, Promise<StoredPlace>>()

function getSupplementalPlace(placeId: string): Promise<StoredPlace> {
  const pending = pendingPlaces.get(placeId)
  if (pending) return pending
  const read = getCachedSupplementalPlace(placeId).finally(() => {
    if (pendingPlaces.get(placeId) === read) pendingPlaces.delete(placeId)
  })
  pendingPlaces.set(placeId, read)
  return read
}

async function getMissingPublicPlaces(existing: { placeId: string }[], venues: PublicVenue[], requestedId?: string): Promise<StoredPlace[]> {
  const db = getDb()
  if (!db) throw new Error('Place directory database unavailable.')
  const source = await getVerifiedMaitredSource(db)
  const holders = new Set(source.holders.map(holder => holder.placeId))
  if (requestedId !== undefined) {
    const venue = venues.find(v => v.placeId === requestedId)
    if (!venue && !holders.has(requestedId)) return []
    if (holders.has(requestedId) || (venue && (venue.publicMealCount > 0 || venue.makanPick))) return [await getSupplementalPlace(requestedId)]
  }
  const standings = await getEatStandings()
  const publicIds = new Set(venues.map(v => v.placeId))
  const ids = new Set([...holders,
    ...venues.filter(v => v.publicMealCount > 0).map(v => v.placeId),
    ...standings.all.filter(row => publicIds.has(row.placeId)).map(row => row.placeId)])
  const present = new Set(existing.map(place => place.placeId))
  return Promise.all([...ids].filter(id => !present.has(id) && (requestedId === undefined || id === requestedId)).map(getSupplementalPlace))
}

/** Every place leaves this module through here: current name and counts, and six meals at most (PLACE_PAGE_MEALS). */
function currentVenue(stored: StoredPlace, venues: PublicVenue[]): StoredPlace {
  const place = withPageMeals(stored)
  const venue = venues.find(v => v.placeId === place.placeId)
  return venue ? { ...place, name: venue.name, slug: placeSlug(venue.name, place.placeId),
    publicMealCount: venue.publicMealCount, lat: place.lat ?? venue.lat, lng: place.lng ?? venue.lng } : place
}

export async function getPlaceIndex(): Promise<PlaceIndexEntry[]> {
  if (WEBSITE_FIXTURES) return fixturePlaceIndex()
  let index: PlaceIndexEntry[] = []
  try {
    const base = await getCachedPlaceIndex()
    const [venues, excludedIds] = await Promise.all([getPublicVenues(), getExcludedPublicVenueIds()])
    index = base.filter(entry => !excludedIds.includes(entry.placeId))
    const completed = index.map(entry => {
      const venue = venues.find(v => v.placeId === entry.placeId)
      return venue ? { ...entry, name: venue.name, slug: placeSlug(venue.name, entry.placeId), meals: venue.publicMealCount } : entry
    })
    return [...completed, ...indexOf((await getMissingPublicPlaces(index, venues)).map(place => currentVenue(place, venues)))]
  } catch (err) {
    console.error('place-directory: failed to complete the index.', err)
    return index
  }
}

/** Every stored place, once per cron run per server; a provider failure is not an empty catalogue. */
async function getCachedPlaceDirectory(): Promise<StoredPlace[]> {
  if (WEBSITE_FIXTURES) return fixtureDirectory()
  const db = getDb()
  if (!db) throw new Error('Place directory database unavailable.')
  const index = await getCachedPlaceIndex()
  return perRun(db, 'directory', async () => {
    const places = await readPlaces(db, index.map((p) => p.placeId))
    return Promise.all(index.map(async entry => places.get(entry.placeId) ?? getSupplementalPlace(entry.placeId)))
  })
}

/**
 * The directory with each meal's file address, for the server-side readers that need one: the photo route's
 * lookup (lib/photo-source.ts) and the Maître d' list's photo check (lib/maitred.ts). Never hand its result
 * to a page or a component; pages use `getPlaceDirectory` / `getPlaceDirectoryStrict`.
 */
export async function getPlaceDirectoryWithSources(): Promise<StoredPlace[] | null> {
  try {
    const directory = await getCachedPlaceDirectory()
    if (WEBSITE_FIXTURES) return directory.map(withPageMeals)
    const [venues, excludedIds] = await Promise.all([getPublicVenues(), getExcludedPublicVenueIds()])
    return [...directory, ...await getMissingPublicPlaces(directory, venues)].filter(place => !excludedIds.includes(place.placeId)).map(place => currentVenue(place, venues))
  } catch (err) {
    console.error('place-directory: failed to build the directory.', err)
    return null
  }
}

/** Maître callers must preserve failed joins as unavailable, separately from a real empty list. */
export async function getPlaceDirectoryStrict(): Promise<PagePlace[] | null> {
  return (await getPlaceDirectoryWithSources())?.map(pagePlace) ?? null
}

/** Existing catalogue callers retain their safe empty rendering and share the same successful cache. */
export async function getPlaceDirectory(): Promise<PagePlace[]> {
  return (await getPlaceDirectoryStrict()) ?? []
}

/**
 * One place by its Google Place id: a single document read, never a scan.
 * Public restaurant projections and current holders can recover an absent aggregate.
 * Unknown IDs never trigger meal queries; recovery reads public meals at that venue only.
 */
export async function getDirectoryPlaceById(placeId: string): Promise<PagePlace | null> {
  const stored = await storedPlaceById(placeId)
  return stored ? pagePlace(stored) : null
}

async function storedPlaceById(placeId: string): Promise<StoredPlace | null> {
  if (WEBSITE_FIXTURES) return fixtureDirectory().find(place => place.placeId === placeId) ?? null
  try {
    const db = getDb()
    if (!db) return null
    const [stored, venues, excludedIds] = await Promise.all([readPlace(db, placeId), getPublicVenues(), getExcludedPublicVenueIds()])
    if (excludedIds.includes(placeId)) return null
    const place = stored ?? (await getMissingPublicPlaces([], venues, placeId))[0] ?? null
    return place ? currentVenue(place, venues) : null
  } catch (err) {
    console.error('place-directory: failed to read a place.', err)
    return null
  }
}

/**
 * A place by its slug, matched on the hash so a renamed place keeps its URL. Two reads.
 *
 * Makan picks (Devon, 24 Dec 2026, "Build it"): a place with a Makan pick and no public meal has a page, but only by its
 * own address. It stays out of the index, so no list, city page or sitemap carries it, and the page asks not to be
 * indexed (lib/restaurant-search.ts). The venue list it is found in is already in memory.
 */
export async function getDirectoryPlace(slug: string): Promise<PagePlace | null> {
  const hash = slugHash(slug)
  if (!hash) return null
  const index = await getPlaceIndex()
  const placeId = index.find((p) => p.hash === hash)?.placeId ?? await getPickedPlaceId(slug)
  return placeId ? getDirectoryPlaceById(placeId) : null
}

const slugHash = (slug: string) => /-([0-9a-f]{6})$/.exec(slug)?.[1]

/**
 * The place id behind a slug whose place has a Makan pick, for the readers that miss it in the index: its page, the claim
 * link on that page (lib/claim-link.ts) and the app's lookup of a shared link (app/api/place-id).
 */
export async function getPickedPlaceId(slug: string): Promise<string | null> {
  const hash = slugHash(slug)
  if (!hash || WEBSITE_FIXTURES) return null
  try {
    return (await getPublicVenues()).find(venue => venue.makanPick && shortHash(venue.placeId) === hash)?.placeId ?? null
  } catch (err) {
    console.error('place-directory: failed to look for a picked venue.', err)
    return null
  }
}
