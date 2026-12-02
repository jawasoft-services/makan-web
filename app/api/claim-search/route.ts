import { NextResponse } from 'next/server'
import { getClaimSearchEntries } from '@/lib/claim-venues'
import { MAX_QUERY, searchVenues } from '@/lib/claim-search'
import { getEatStandings } from '@/lib/eat-standings'
import { getPlaceDirectory } from '@/lib/place-directory'
import { photoAllowed } from '@/lib/dish-wall'
import { thumbUrl } from '@/lib/thumb'

/** The first few results carry their own meal photos; the rest show words only, to keep image loads small. */
const PHOTO_RESULTS = 3

/**
 * RM20364 — "Find your restaurant" uses the completed public venue directory.
 * Devon, 2 Dec 2026: each result shows the owner their restaurant's own activity before they claim it: its public
 * meal count, its city rank when it has one, and up to three of its meal photos. All of it comes from the hourly
 * cached readers the partner page already uses, so a search adds no database read or paid call.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? ''
  if (query.length > MAX_QUERY * 2) return NextResponse.json({ results: [] }, { status: 400 })
  const found = searchVenues(await getClaimSearchEntries(), query)
  const [standings, directory] = found.length ? await Promise.all([getEatStandings(), getPlaceDirectory()]) : [null, []]
  const byId = new Map(directory.map(place => [place.placeId, place]))
  const results = found.map(({ placeId, name, area, path, meals }, i) => {
    const board = standings?.cities.find(city => city.rows.some(row => row.placeId === placeId))
    const rank = board ? { n: board.rows.findIndex(row => row.placeId === placeId) + 1, city: board.city } : null
    const photos = i < PHOTO_RESULTS ? (byId.get(placeId)?.meals ?? []).filter(photoAllowed).slice(0, 3).map(m => m.thumb || thumbUrl(m.src, 96)) : []
    return { name, area, path, meals: meals ?? 0, rank, photos }
  })
  return NextResponse.json({ results }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
}
