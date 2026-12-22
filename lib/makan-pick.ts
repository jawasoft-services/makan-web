import type { MaitredPlaceState } from '@/lib/aggregates/types'

/** The Makan team's own dish at a venue nobody holds the crown at (restaurants.makanPick, munchies-rn
 * functions/dishGuidance/makanPick.js). `pork: true` must be said wherever the dish is shown. */
export interface MakanPick { name: string; pork?: true }

export function readMakanPick(venue: Record<string, unknown>): MakanPick | null {
  const raw = venue.makanPick as { name?: unknown; pork?: unknown } | null | undefined
  if (!raw || typeof raw !== 'object' || venue.isTestVenue === true || venue.dishNamesPolicy === 'venue_opt_out') return null
  // A holder the site hides (private name, closed account) still holds the title.
  if ((venue.maitredStatus as { hasHolder?: unknown } | null | undefined)?.hasHolder === true) return null
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  return name && name.length <= 140 ? { name, ...(raw.pork === true ? { pork: true as const } : {}) } : null
}

/**
 * Never beside a Maître d’, and never when the site could not read who holds the title. A place nobody has earned a
 * standing at also reads as `unavailable` (lib/maitred.ts), so `listRead` says whether the list itself was read.
 */
export function shownMakanPick(pick: MakanPick | undefined, status: MaitredPlaceState['status'], listRead: boolean): MakanPick | null {
  return pick && status !== 'held' && (status !== 'unavailable' || listRead) ? pick : null
}
