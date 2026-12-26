/**
 * RM20616 A12 U3 — which public addresses the Share v2 pages take over when SHARE_V2_PAGES is on.
 * The pages live under an internal `share-v2` segment, so the pages they replace are not edited
 * at all: with the switch off nothing is rewritten and the site serves exactly what it served before.
 *
 *   /places/<slug>   /id/places/<slug>     the restaurant page
 *   /meal/<id>       /id/meal/<id>         a shared meal
 *   /u/<slug>        /id/u/<slug>          a public profile (no page before this unit)
 *
 * Only the exact two-segment address is taken: `/places`, `/places/<slug>/opengraph-image` and
 * everything else pass through untouched.
 */
export type ShareV2Kind = 'place' | 'meal' | 'profile' | 'invited'
export type ShareV2Target = { kind: ShareV2Kind; locale: 'en' | 'id'; path: string }

const SEGMENTS: Record<string, ShareV2Kind> = { places: 'place', meal: 'meal', u: 'profile' }
const PLACE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{6}$/
const KEY = /^[A-Za-z0-9_-]{1,80}$/

export function shareV2Target(pathname: string): ShareV2Target | null {
  const parts = pathname.split('/')
  // '' , ['id'], segment, key
  const locale = parts[1] === 'id' ? 'id' : 'en'
  const rest = locale === 'id' ? parts.slice(2) : parts.slice(1)
  if (parts[0] !== '' || rest.length !== 2) return null
  const [segment, key] = rest
  const kind = Object.hasOwn(SEGMENTS, segment) ? SEGMENTS[segment] : null
  if (!kind || !KEY.test(key)) return null
  // A place address that is not in its canonical form stays with the existing page, which redirects it.
  if (kind === 'place' && (key.length > 80 || !PLACE_SLUG.test(key))) return null
  return { kind, locale, path: `/${locale}/share-v2/${segment}/${key}` }
}

/**
 * RM21305 ("Who are you taking?", Devon, 23 Dec 2026): a restaurant link that names a dish, as the app's invite step sends
 * it (/places/<slug>?src=invite&d=nasi-campur), opens the invited page. It is not behind SHARE_V2_PAGES. Any other
 * restaurant address, and a `d` that is not one plain slug, is left to the page it always had.
 */
const DISH_SLUG = /^[\p{L}\p{N}\p{M}]+(?:-[\p{L}\p{N}\p{M}]+)*$/u

export function invitedTarget(pathname: string, dish: string | null): ShareV2Target | null {
  if (!dish || dish.length > 80 || !DISH_SLUG.test(dish)) return null
  const place = shareV2Target(pathname)
  if (place?.kind !== 'place') return null
  return { kind: 'invited', locale: place.locale, path: `${place.path.replace('/share-v2/places/', '/share-v2/invited/')}/${encodeURIComponent(dish)}` }
}

/**
 * The internal addresses are never public. proxy.ts answers a direct request for one as it answers
 * any unknown page. The address is compared as the router will read it, not as it was typed:
 * percent-decoded, lower-cased, with doubled slashes and dot segments removed. An address that
 * cannot be decoded is treated as internal.
 */
export function isShareV2InternalPath(pathname: string): boolean {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return true
  }
  const segments: string[] = []
  for (const part of decoded.replace(/\\/g, '/').toLowerCase().split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') segments.pop()
    else segments.push(part.trim())
  }
  const first = segments[0] === 'id' || segments[0] === 'en' ? segments[1] : segments[0]
  return first === 'share-v2'
}
