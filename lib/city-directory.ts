import 'server-only'
import { getPlaceIndex } from '@/lib/place-directory'
import { getEatStandings } from '@/lib/eat-standings'
import { cityPages, type CityPage } from '@/lib/city-pages'

export type { CityPage, CityPagePlace } from '@/lib/city-pages'

/**
 * The city landing pages, from the same hourly cached place index and standings snapshot the
 * directory and the sitemap read: no Firestore read of its own.
 */
export async function getCityPages(locale = 'en'): Promise<CityPage[]> {
  const [index, standings] = await Promise.all([getPlaceIndex(), getEatStandings()])
  const matchupIds = new Set(standings.all.filter(row => row.matchups > 0).map(row => row.placeId))
  return cityPages(index, matchupIds, locale)
}

/** One city page by slug, or null when the city has none. */
export async function getCityPage(slug: string, locale = 'en'): Promise<CityPage | null> {
  return (await getCityPages(locale)).find(page => page.slug === slug) ?? null
}
