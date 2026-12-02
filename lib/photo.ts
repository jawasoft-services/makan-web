/**
 * Website photo protection (Devon, 2 Dec 2026): a diner's photo reaches a browser only through
 * /api/photo, by the meal's id. No page, RSC payload or JSON-LD carries a Firebase Storage address
 * or its download token, so the original cannot be read out of the HTML. Client-safe: no imports,
 * no secrets.
 */

/**
 * Sizes the photo route serves; anything else is refused. 96 and 192 serve the home page's small photos at
 * twice their size on screen: the globe pins and standings faces (46 px at most) and the phone feed rows
 * (96 px). Devon, 28 Nov 2026: "can we downsize? they are small so dont need to all be highest quality".
 * 720 is the largest: the route never serves a copy near the original's size.
 */
export const PHOTO_WIDTHS = [96, 192, 240, 480, 720] as const
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number]

/** A meal id as the app writes one. The same rule the meal pages check before any read. */
export const MEAL_PHOTO_ID = /^[A-Za-z0-9_-]{8,64}$/

/** The resized WebP copy of a meal's photo. */
export function mealPhotoUrl(mealId: string, width: PhotoWidth): string {
  return `/api/photo/${mealId}/${width}`
}

/**
 * The same photo as a JPEG, for `og:image` and `twitter:image` only: some link previews do not draw WebP.
 * One size, so a preview adds one cached file per meal, not one per width.
 */
export function mealPhotoJpegPath(mealId: string): string {
  return `/api/photo/${mealId}/${PREVIEW_WIDTH}.jpg`
}
export const PREVIEW_WIDTH = 720

/**
 * Photos that are not found by a meal id: a Maître d' holder's profile photo and their venue's photo (by
 * place id), a shared place link's photo (by place id), a public profile's photo (by its public key) and a
 * shared meal's author photo (by meal id). The server looks each one up from the subject; the address
 * names the subject, never the file.
 */
export const SUBJECT_PHOTO_KINDS = ['holder', 'crown', 'place', 'profile', 'author'] as const
export type SubjectPhotoKind = (typeof SUBJECT_PHOTO_KINDS)[number]

export function subjectPhotoUrl(kind: SubjectPhotoKind, id: string, width: PhotoWidth): string {
  return `/api/photo/x/${kind}/${encodeURIComponent(id)}/${width}`
}
export function subjectPhotoJpegPath(kind: SubjectPhotoKind, id: string): string {
  return `/api/photo/x/${kind}/${encodeURIComponent(id)}/${PREVIEW_WIDTH}.jpg`
}

/** The width segment of a photo address: a served width, or 720.jpg. Null for anything else. */
export function parsePhotoWidth(segment: string): { width: PhotoWidth; jpeg: boolean } | null {
  const match = /^(\d{2,3})(\.jpg)?$/.exec(segment)
  if (!match) return null
  const width = Number(match[1]) as PhotoWidth
  if (!PHOTO_WIDTHS.includes(width)) return null
  if (match[2] && width !== PREVIEW_WIDTH) return null
  return { width, jpeg: Boolean(match[2]) }
}

/**
 * How long a served photo may be reused, at the CDN and in a browser: one day. The old thumbnails were
 * kept for a year, which also kept a photo its owner had since made private or deleted. A page stops
 * linking such a photo within about two hours (the hourly aggregate plus its cache); with this, a copy
 * someone already has the address of stops being served within a day more. Shorter would re-download and
 * re-resize every photo in use more often; the cost is one resize per photo per size per day at most,
 * and only for photos someone actually opens.
 *
 * After its day, the CDN may hand out the copy it has once more while it fetches a new one in the
 * background (`stale-while-revalidate`, one further day at most). A visitor then never waits on a resize for
 * a photo that is opened daily, and the home page's hundreds of small photos do not all go cold together.
 * A photo that has since been hidden answers 404 on that background fetch, which replaces the old copy. So
 * a hidden photo is gone from the CDN within a day in normal use, and within two days at the very most, after
 * the two to three hours the pages and this server's own ten-minute answers take to drop it.
 *
 * No `s-maxage`: it tells a shared cache never to serve a stale copy (RFC 9111 gives it the meaning of
 * proxy-revalidate, and Cloud CDN's "serve stale content" page says the same), which would switch
 * stale-while-revalidate off. `max-age` sets the CDN's day and the browser's. Checked against Google's
 * documentation on 2 Dec 2026, not measured on this site's CDN.
 */
export const PHOTO_CACHE_SECONDS = 24 * 60 * 60
export const PHOTO_CACHE_CONTROL = `public, max-age=${PHOTO_CACHE_SECONDS}, stale-while-revalidate=${PHOTO_CACHE_SECONDS}`

/**
 * Security audit, 30 Nov 2026: the resize route buffered any object in the bucket whole, so a large
 * non-image upload could take an instance out of memory. Meal photos are a few MB at most; anything
 * past these limits is refused.
 */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024
/** Decoded size limit for sharp (about 7,000 × 7,000): a 48 MP phone photo still resizes. */
export const PHOTO_MAX_PIXELS = 50_000_000

/**
 * Whether an upstream answer may be resized: not a known non-image type, and not declared larger than the byte
 * limit. The app uploaded meal photos as application/octet-stream until RM20283, so a missing or generic type
 * passes; sharp refuses anything that is not an image, and the byte and pixel caps bound the memory.
 */
export function photoUpstreamOk(contentType: string | null, contentLength: string | null): boolean {
  const type = (contentType ?? '').trim().toLowerCase()
  if (type && !/^(image\/|application\/octet-stream|binary\/octet-stream)/.test(type)) return false
  if (contentLength === null) return true
  const n = Number(contentLength)
  return Number.isFinite(n) && n >= 0 && n <= PHOTO_MAX_BYTES
}

const FIREBASE_ORIGIN = 'https://firebasestorage.googleapis.com/'
const BUCKET_PATH = '/v0/b/munchies-expo.firebasestorage.app/o/'

/**
 * The original photo's address if, and only if, it is an object in this project's
 * bucket: https, the Firebase Storage host and the exact bucket path. Anything
 * else (another bucket with the same prefix, http, a redirecting host) is
 * null. Only the `alt` and `token` query parameters survive, so the photo
 * route fetches nothing but the file the app itself links to. Server use only:
 * the result is never sent to a browser.
 */
export function storageSource(u: string): string | null {
  let url: URL
  try {
    url = new URL(u)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.host !== 'firebasestorage.googleapis.com' || !url.pathname.startsWith(BUCKET_PATH)) return null
  const query = new URLSearchParams()
  for (const key of ['alt', 'token']) {
    const value = url.searchParams.get(key)
    if (value !== null) query.set(key, value)
  }
  return `${FIREBASE_ORIGIN}${url.pathname.slice(1)}${query.size ? `?${query}` : ''}`
}
