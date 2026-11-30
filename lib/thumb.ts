/**
 * Sizes the resize route accepts; anything else falls back to the original. 96 and 192 serve the home page's
 * small photos at twice their size on screen: the globe pins and standings faces (46 px at most) and the phone
 * feed rows (96 px). Devon, 28 Nov 2026: "can we downsize? they are small so dont need to all be highest quality".
 */
export const THUMB_WIDTHS = [96, 192, 240, 480, 720, 960] as const
export type ThumbWidth = (typeof THUMB_WIDTHS)[number]

const FIREBASE_ORIGIN = 'https://firebasestorage.googleapis.com/'

/**
 * Security audit, 30 Nov 2026: the resize route buffered any object in the bucket whole, so a large
 * non-image upload could take an instance out of memory. Meal photos are a few MB at most; anything
 * past these limits goes to the browser as the original instead of being resized.
 */
export const THUMB_MAX_BYTES = 15 * 1024 * 1024
/** Decoded size limit for sharp (about 7,000 × 7,000): a 48 MP phone photo still resizes. */
export const THUMB_MAX_PIXELS = 50_000_000

/**
 * Whether an upstream answer may be resized: not a known non-image type, and not declared larger than the byte
 * limit. The app uploaded meal photos as application/octet-stream until RM20283, so a missing or generic type
 * passes; sharp refuses anything that is not an image, and the byte and pixel caps bound the memory.
 */
export function thumbUpstreamOk(contentType: string | null, contentLength: string | null): boolean {
  const type = (contentType ?? '').trim().toLowerCase()
  if (type && !/^(image\/|application\/octet-stream|binary\/octet-stream)/.test(type)) return false
  if (contentLength === null) return true
  const n = Number(contentLength)
  return Number.isFinite(n) && n >= 0 && n <= THUMB_MAX_BYTES
}

/**
 * The one address each thumbnail has: `w` and `u` only. Extra parameters made every request a new CDN
 * entry, so a script could make each request a fresh download and resize; the route sends those to
 * this address instead.
 */
export function canonicalThumbQuery(search: URLSearchParams): string | null {
  const keys = [...search.keys()]
  if (keys.length === 2 && keys[0] === 'w' && keys[1] === 'u') return null
  const u = search.get('u'), w = search.get('w')
  if (u === null || w === null) return null
  return `w=${encodeURIComponent(w)}&u=${encodeURIComponent(u)}`
}
const BUCKET_PATH = '/v0/b/munchies-expo.firebasestorage.app/o/'

/**
 * A resized copy of a Firebase meal photo via /api/thumb, or the original
 * URL for anything else. Client-safe: no imports, no secrets.
 */
export function thumbUrl(src: string, width: ThumbWidth): string {
  if (!src.startsWith(FIREBASE_ORIGIN)) return src
  return `/api/thumb?w=${width}&u=${encodeURIComponent(src)}`
}

/**
 * The original photo's URL if, and only if, it is an object in this project's
 * bucket: https, the Firebase Storage host and the exact bucket path. Anything
 * else (another bucket with the same prefix, http, a redirecting host) is
 * null. Only the `alt` and `token` query parameters survive, so the resize
 * route fetches nothing but the file the app itself links to.
 */
export function thumbSource(u: string): string | null {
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
