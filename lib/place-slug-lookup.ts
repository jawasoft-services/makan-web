/*
 * Table cards and app shares link to /places/<name>-<6 hex of sha1(placeId)> (lib/slug.ts placeSlug; munchies-rn
 * functions/ownerPage/view.js tableCardLink, utils/shareLinks.ts). The iPhone link file opens those links in the
 * installed app, which needs the venue's place id to open its page. A production phone has no venue list to match the
 * hash against, so it asks app/api/place-id. This only matches; it reads nothing itself.
 */

const SLUG = /^[a-z0-9-]{1,80}-([0-9a-f]{6})$/

type IndexEntry = { placeId: string; slug: string; hash: string }

/** The place id a slug names, or null for a malformed slug, no match, or a hash two places share without an exact slug. */
export function placeIdForSlug(slug: string, index: readonly IndexEntry[]): string | null {
  const hash = SLUG.exec(slug)?.[1]
  if (!hash) return null
  const matches = index.filter((entry) => entry.hash === hash)
  if (matches.length === 1) return matches[0].placeId
  // Two places share the hash: only the whole current slug settles it (a renamed one then opens on the website).
  const exact = matches.filter((entry) => entry.slug === slug)
  return exact.length === 1 ? exact[0].placeId : null
}
