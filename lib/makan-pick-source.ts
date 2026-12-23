import 'server-only'
import { getPublicVenues } from '@/lib/public-venues'
import { getMaitredDirectory } from '@/lib/maitred'
import { WEBSITE_FIXTURES, fixtureMakanPick } from '@/lib/website-fixtures'
import { shownMakanPick, type MakanPick } from '@/lib/makan-pick'
import type { MaitredPlaceState } from '@/lib/aggregates/types'

/**
 * The Makan pick a place's page shows, or null. From the public venue list and the Maître d’ list the page already
 * holds: no read of its own. A failure is no pick.
 */
export async function getMakanPick(placeId: string, status: MaitredPlaceState['status']): Promise<MakanPick | null> {
  if (status === 'held') return null
  try {
    const pick = WEBSITE_FIXTURES ? fixtureMakanPick(placeId) : (await getPublicVenues()).find(venue => venue.placeId === placeId)?.makanPick
    if (!pick) return null
    return shownMakanPick(pick, status, (await getMaitredDirectory()).status !== 'unavailable')
  } catch (error) {
    console.error('makan-pick: venue list unavailable.', error instanceof Error ? error.message : error)
    return null
  }
}
