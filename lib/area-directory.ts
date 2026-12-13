import 'server-only'
import seed from '@/lib/data/place-cities.json'
import { getPlaceIndex } from '@/lib/place-directory'
import { getEatStandings } from '@/lib/eat-standings'
import { getPublicVenues } from '@/lib/public-venues'
import { WEBSITE_FIXTURES, fixtureDirectory } from '@/lib/website-fixtures'
import { areaPages, type AreaPage, type Coordinates } from '@/lib/area-pages'

export type { AreaPage } from '@/lib/area-pages'

const SEED = seed as Record<string, { lat?: number | null; lng?: number | null }>

/**
 * Where each place is: the venue's stored coordinates, else the standings row's, else the checked-in seed
 * (lib/data/place-cities.json). All three are already cached or bundled: no Firestore read and no Places call
 * of its own.
 */
async function placeCoordinates(): Promise<Map<string, Coordinates>> {
  const out = new Map<string, Coordinates>()
  if (WEBSITE_FIXTURES) {
    for (const place of fixtureDirectory()) out.set(place.placeId, { lat: place.lat, lng: place.lng })
    return out
  }
  for (const [placeId, row] of Object.entries(SEED)) {
    if (typeof row.lat === 'number' && typeof row.lng === 'number') out.set(placeId, { lat: row.lat, lng: row.lng })
  }
  const standings = await getEatStandings()
  for (const row of standings.all) if (row.lat !== null && row.lng !== null) out.set(row.placeId, { lat: row.lat, lng: row.lng })
  try {
    for (const venue of await getPublicVenues()) if (venue.lat !== null && venue.lng !== null) out.set(venue.placeId, { lat: venue.lat, lng: venue.lng })
  } catch (error) {
    console.error('area-directory: venue coordinates unavailable; using the standings and the seed.', error)
  }
  return out
}

/** The area pages that clear the floor, from the same hourly caches the city pages and the sitemap read. */
export async function getAreaPages(locale = 'en'): Promise<AreaPage[]> {
  const [index, standings, coordinates] = await Promise.all([getPlaceIndex(), getEatStandings(), placeCoordinates()])
  return areaPages(index, coordinates, standings.all, locale)
}

/** One area page by slug, or null when the area is under the floor or unknown. */
export async function getAreaPage(slug: string, locale = 'en'): Promise<AreaPage | null> {
  return (await getAreaPages(locale)).find(page => page.slug === slug) ?? null
}
