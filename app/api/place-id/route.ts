import { NextResponse } from 'next/server'
import { getPickedPlaceId, getPlaceIndex } from '@/lib/place-directory'
import { placeIdForSlug } from '@/lib/place-slug-lookup'

/**
 * A venue's place id for its /places/ slug, for the app (munchies-rn services/placeSlugLookup.ts): a table card or a
 * shared place link opened in the installed app lands on the venue's page instead of this website. It reads only the
 * cached place index the /places/ pages already use (lib/place-directory.ts), so a lookup adds no database read on a
 * warm server (a place with only a Makan pick is found in the venue list, already in memory), and the CDN keeps each answer for an hour. A place id is public: every venue page links to /p/<id>.
 */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') ?? ''
  if (slug.length > 120) return NextResponse.json({ placeId: null }, { status: 400 })
  const placeId = placeIdForSlug(slug, await getPlaceIndex()) ?? await getPickedPlaceId(slug)
  return placeId
    ? NextResponse.json({ placeId }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
    : NextResponse.json({ placeId: null }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } })
}
