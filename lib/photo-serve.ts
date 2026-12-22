import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withImageSlot } from '@/lib/image-slots'
import { CARD_WIDTH, PHOTO_CACHE_CONTROL, PHOTO_MAX_BYTES, PHOTO_MAX_PIXELS, parsePhotoWidth, photoUpstreamOk } from '@/lib/photo'
import { PhotoBusy, SMALL_PHOTO_MAX, type PhotoSource } from '@/lib/photo-source'
import { rateLimited } from '@/lib/rate-limit'

/**
 * Website photo protection (Devon, 2 Dec 2026): the one way a diner's photo leaves the server. The file is
 * fetched here, resized (720 px at most) and sent as WebP, or as a JPEG for link previews. The browser is
 * never sent to the original: a refusal, a busy server and a failed resize are all plain errors. A share card
 * (lib/photo.ts) leaves the same way, as a JPEG at its own size, 1200 px wide at most.
 *
 *   404  nothing to show at this address (unknown, not public, hidden, or not a size the site uses)
 *   429  this address is asking for more photos than a page holds, or for too many nobody has looked up yet
 *   503  the lookup, the download or the resize failed; try again
 *
 * Each address the CDN does not hold costs a function run, a download of the original and a resize, and a
 * page shows a few dozen photos at most; a stream of new addresses from one visitor is not a page.
 */
const LIMIT = { burst: 120, perMinute: 120 }
/**
 * Small sizes (240 px and under) have their own, wider limit: the home page's globe loads one 96 px photo per
 * venue, several hundred in all, and each is made from the app's small copy (lib/photo-source.ts), which costs
 * little. The sizes worth copying, 480 and 720, keep the limit above.
 */
const SMALL_LIMIT = { burst: 900, perMinute: 900 }
/** The longest an original may take to arrive before the resize gives up. */
const FETCH_MS = 15_000

/** Search engines must not index a photo on its own; other sites' pages cannot embed it. */
const ALWAYS = { 'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin' }

function refuse(status: 404 | 429 | 503, cache: string, extra: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { ...ALWAYS, 'Cache-Control': cache, ...extra } })
}

/** A photo at one of the served widths (the last segment of its address: a width, or 720.jpg). */
export async function servePhoto(request: Request, widthSegment: string, find: (width: number, mayRead: () => boolean) => Promise<PhotoSource | null>): Promise<Response> {
  return serve(request, parsePhotoWidth(widthSegment), find)
}

/**
 * A share card: one JPEG per card, never enlarged and never wider than CARD_WIDTH, at a quality that keeps its
 * lettering clean. `find` is null for an address that is not a card's.
 */
export async function serveCard(request: Request, find: ((mayRead: () => boolean) => Promise<PhotoSource | null>) | null): Promise<Response> {
  if (!find) return serve(request, null, async () => null)
  return serve(request, { width: CARD_WIDTH, jpeg: true, quality: 90 }, (_width, mayRead) => find(mayRead))
}

async function serve(request: Request, size: { width: number; jpeg: boolean; quality?: number } | null, find: (width: number, mayRead: () => boolean) => Promise<PhotoSource | null>): Promise<Response> {
  // One address per photo and size. A query string would make each request a new CDN entry, so a script could
  // make every request a fresh download and resize; an address with one is simply not a photo.
  if (new URL(request.url).search) return refuse(404, 'public, max-age=60, s-maxage=300')
  // A short shared life for "nothing here": a script walking ids is answered by the CDN, not by a lookup each time.
  const gone = () => refuse(404, 'public, max-age=60, s-maxage=300')
  if (!size) return gone()
  const small = size.width <= SMALL_PHOTO_MAX
  if (rateLimited(request, small ? 'photo-small' : 'photo', small ? SMALL_LIMIT : LIMIT)) return refuse(429, 'no-store', { 'Retry-After': '60' })
  let source: PhotoSource | null
  try {
    // A photo the server has not looked up before costs database reads; those are held to the stricter limit
    // whatever the size, so walking made-up ids is cut off after a page's worth.
    source = await find(size.width, () => !rateLimited(request, 'photo-lookup', LIMIT))
  } catch (error) {
    if (error instanceof PhotoBusy) return refuse(429, 'no-store', { 'Retry-After': '60' })
    return refuse(503, 'no-store', { 'Retry-After': '30' })
  }
  if (!source) return gone()
  try {
    const found = source
    const out = await withImageSlot(async () => {
      const input = 'local' in found ? await readFile(join(process.cwd(), 'public', found.local.slice(1))) : await download(found.remote)
      if (!input) return null
      const sharp = (await import('sharp')).default
      sharp.cache(false)   // libvips' operation cache only holds memory between one-off resizes
      const resized = sharp(input, { limitInputPixels: PHOTO_MAX_PIXELS }).rotate().resize({ width: size.width, withoutEnlargement: true })
      return size.jpeg ? resized.jpeg({ quality: size.quality ?? 80 }).toBuffer() : resized.webp({ quality: 72 }).toBuffer()
    }, { maxWaitMs: 10_000 })
    if (!out) return refuse(503, 'no-store', { 'Retry-After': '30' })
    return new Response(new Uint8Array(out), {
      headers: {
        ...ALWAYS,
        'Content-Type': size.jpeg ? 'image/jpeg' : 'image/webp',
        'Cache-Control': PHOTO_CACHE_CONTROL,
      },
    })
  } catch {
    return refuse(503, 'no-store', { 'Retry-After': '30' })
  }
}

/** A message's preview picture, the size link previews are drawn at. */
const ROW = { width: 1200, height: 630, gap: 6 }

/**
 * One to three photos side by side as one JPEG, for a link preview ("Add me", lib/add-me.ts). `find` returns the files,
 * or null for an address that names nothing. A photo that cannot be fetched fails the whole picture: never a hole.
 */
export async function servePhotoRow(request: Request, find: (mayRead: () => boolean) => Promise<PhotoSource[] | null>): Promise<Response> {
  const gone = () => refuse(404, 'public, max-age=60, s-maxage=300')
  if (new URL(request.url).search) return gone()
  if (rateLimited(request, 'photo', LIMIT)) return refuse(429, 'no-store', { 'Retry-After': '60' })
  try {
    const sources = await find(() => !rateLimited(request, 'photo-lookup', LIMIT))
    if (!sources?.length) return gone()
    const out = await withImageSlot(async () => {
      const files = await Promise.all(sources.map((source) => 'local' in source ? readFile(join(process.cwd(), 'public', source.local.slice(1))) : download(source.remote)))
      const sharp = (await import('sharp')).default
      sharp.cache(false)
      const cell = Math.floor((ROW.width - ROW.gap * (files.length - 1)) / files.length)
      const parts = []
      for (const [index, file] of files.entries()) {
        if (!file) return null
        const input = await sharp(file, { limitInputPixels: PHOTO_MAX_PIXELS }).rotate().resize({ width: cell, height: ROW.height, fit: 'cover' }).toBuffer()
        parts.push({ input, left: index * (cell + ROW.gap), top: 0 })
      }
      return sharp({ create: { width: ROW.width, height: ROW.height, channels: 3, background: '#ffffff' } }).composite(parts).jpeg({ quality: 80 }).toBuffer()
    }, { maxWaitMs: 10_000 })
    if (!out) return refuse(503, 'no-store', { 'Retry-After': '30' })
    return new Response(new Uint8Array(out), { headers: { ...ALWAYS, 'Content-Type': 'image/jpeg', 'Cache-Control': PHOTO_CACHE_CONTROL } })
  } catch (error) {
    if (error instanceof PhotoBusy) return refuse(429, 'no-store', { 'Retry-After': '60' })
    return refuse(503, 'no-store', { 'Retry-After': '30' })
  }
}

/**
 * The original's bytes, or null when it is refused (not an image, too large, too slow, not found).
 * no-store: the resized result is what the CDN keeps; holding each 1-3 MB original in Next's fetch cache
 * filled Cloud Run's in-memory disk and drove the instances out of memory (RM20773).
 * 30 Nov 2026: never await a body cancel here. Under Next's fetch it did not settle, so each refused or
 * oversized original held an image slot for good. A refused answer is simply left; the byte cap and a time
 * limit abort the download instead.
 */
export async function download(url: string): Promise<Buffer | null> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), FETCH_MS)
  try {
    const upstream = await fetch(url, { cache: 'no-store', signal: abort.signal })
    if (!upstream.ok || !upstream.body || !photoUpstreamOk(upstream.headers.get('content-type'), upstream.headers.get('content-length'))) {
      abort.abort()
      return null
    }
    const reader = upstream.body.getReader()
    const parts: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > PHOTO_MAX_BYTES) { abort.abort(); return null }
      parts.push(value)
    }
    return Buffer.concat(parts, size)
  } finally {
    clearTimeout(timer)
  }
}
