/**
 * Which `restaurants` documents never count as a public venue: test venues, closed or merged ones, and duplicates of a
 * canonical place. A pure check with no database import, so readers that only need the filter (the homepage meal map)
 * don't load the aggregate store; `lib/public-venues.ts` re-exports it.
 */
export function excludesPublicVenue(v: Record<string, unknown>, placeId: string): boolean {
  return v.isTestVenue === true || (v.state !== undefined && v.state !== 'active') || Boolean(v.replacedByCanonicalPlaceId)
    || (typeof v.canonicalPlaceId === 'string' && v.canonicalPlaceId !== placeId)
}
