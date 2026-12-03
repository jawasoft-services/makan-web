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
 *
 * 3 Dec 2026: also the host of a table invite and of a taste-match link, by the invite's public id. The address
 * never carries the invite's secret (a table invite keeps it out of every address on purpose), and these two are
 * served at 240 px at most.
 */
export const SUBJECT_PHOTO_KINDS = ['holder', 'crown', 'place', 'profile', 'author', 'table-host', 'taste-host'] as const
export type SubjectPhotoKind = (typeof SUBJECT_PHOTO_KINDS)[number]
/** The kinds served at small sizes only: a host's face is shown at 112 px at most. */
export const HOST_PHOTO_KINDS: readonly SubjectPhotoKind[] = ['table-host', 'taste-host']
/** An invite's public id, as the app writes one (table invites and taste-match links alike). */
export const INVITE_PUBLIC_ID = /^[A-Za-z0-9_-]{12}$/

export function subjectPhotoUrl(kind: SubjectPhotoKind, id: string, width: PhotoWidth): string {
  return `/api/photo/x/${kind}/${encodeURIComponent(id)}/${width}`
}
export function subjectPhotoJpegPath(kind: SubjectPhotoKind, id: string): string {
  return `/api/photo/x/${kind}/${encodeURIComponent(id)}/${PREVIEW_WIDTH}.jpg`
}

/**
 * Share cards (Devon, 3 Dec 2026: "Approve plan", cards keep their size). A card is a picture Makan composed to be
 * posted: the link-preview card the app's backend draws for a meal, a place or a profile (1200 x 630, one per
 * language) and a meal's story card (1080 x 1920). It is served by its subject, like a photo, at its own size and
 * never wider than CARD_WIDTH: link previews are drawn sharp from 1200 x 630, and 720 would soften the words on the
 * card. The 720 limit above still holds for every photo; a card is cropped and lettered, never the diner's file.
 *
 *   /api/photo/card/<meal|place|profile>/<id>/<en|id>.jpg   the stored card for that language
 *   /api/photo/card/meal/<id>/story.jpg                     the meal's story card
 */
export const CARD_KINDS = ['meal', 'place', 'profile'] as const
export type CardKind = (typeof CARD_KINDS)[number]
export const CARD_FILES = ['en', 'id', 'story'] as const
export type CardFile = (typeof CARD_FILES)[number]
export const CARD_WIDTH = 1200

export function cardPhotoPath(kind: CardKind, id: string, file: CardFile): string {
  return `/api/photo/card/${kind}/${encodeURIComponent(id)}/${file}.jpg`
}

/** The last segment of a card address: en.jpg, id.jpg or story.jpg (a meal's only). Null for anything else. */
export function parseCardFile(kind: string, segment: string): CardFile | null {
  const file = /^(en|id|story)\.jpg$/.exec(segment)?.[1] as CardFile | undefined
  if (!file || !CARD_KINDS.includes(kind as CardKind)) return null
  return file === 'story' && kind !== 'meal' ? null : file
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
 * How long a served photo may be reused, at the CDN and in a browser: 28 days, then one further day in which the
 * CDN may hand out its copy while it fetches a new one in the background (`stale-while-revalidate`).
 *
 * Devon, 3 Dec 2026 ("Yes, 30 days"): a photo the CDN did not hold took 1-5 seconds to arrive (fetched, resized,
 * four at a time per instance), so on a quiet site most visitors met photos that popped in late; with the CDN
 * warm the home page showed none. A day was too short to stay warm. About a month keeps the photos people open
 * in the CDN and resizes each one far less often.
 *
 * The trade, accepted by Devon: a page stops linking a photo its owner has hidden, made private or deleted
 * within about two hours (the hourly aggregate plus its cache), as before; but a copy someone already has the
 * address of may still be served for up to 29 days after that (28 fresh, then once more stale while the
 * background fetch answers 404 and replaces it), instead of up to two. 29 days plus the two hours stays inside
 * the privacy policy's "deletes or anonymises personal data within 30 days". The old thumbnails were kept for a year.
 *
 * No `s-maxage`: it tells a shared cache never to serve a stale copy (RFC 9111 gives it the meaning of
 * proxy-revalidate, and Cloud CDN's "serve stale content" page says the same), which would switch
 * stale-while-revalidate off. `max-age` sets the CDN's life and the browser's. Checked against Google's
 * documentation on 2 Dec 2026, not measured on this site's CDN.
 */
export const PHOTO_CACHE_SECONDS = 28 * 24 * 60 * 60
/** The further day the CDN may serve its copy while it refreshes it in the background. */
export const PHOTO_STALE_SECONDS = 24 * 60 * 60
export const PHOTO_CACHE_CONTROL = `public, max-age=${PHOTO_CACHE_SECONDS}, stale-while-revalidate=${PHOTO_STALE_SECONDS}`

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

/** A fixture's bundled photo, by the same allow-list the place card uses. Never a path a request chose. */
export const LOCAL_FIXTURE_PHOTO = /^\/redesign\/[a-z0-9-]+\.(jpg|png|webp)$/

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

/**
 * Whether a stored address is one of Makan's own photos, so the photo route will serve it by its subject. A page
 * asks this before it links a subject's photo or card: anything else gets no picture, never a broken one. In the
 * fixture lane (`fixtures`) the bundled files stand in for the bucket. The address itself is never sent anywhere.
 */
export function isOwnPhoto(address: unknown, fixtures: boolean): boolean {
  if (typeof address !== 'string' || !address) return false
  return fixtures ? LOCAL_FIXTURE_PHOTO.test(address) : storageSource(address) !== null
}

/**
 * Whether a meal's stored story card is a card: one of Makan's own files, and not the meal's own photo under another
 * name. A record whose card names the photo's file gets no card, so the photo keeps its 720 px limit; the meal page
 * and the card route both ask this, and agree. The same file is the same file whatever its token.
 */
export function isStoryCard(card: unknown, photo: unknown, fixtures: boolean): boolean {
  if (!isOwnPhoto(card, fixtures)) return false
  const file = (address: unknown) => (typeof address !== 'string' ? null : fixtures ? address : storageSource(address)?.split('?')[0] ?? null)
  return file(card) !== file(photo)
}
