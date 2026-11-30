import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { NextResponse } from 'next/server'
import { rateLimited } from '@/lib/rate-limit'
import { canonicalThumbQuery, THUMB_MAX_BYTES, THUMB_MAX_PIXELS, THUMB_WIDTHS, thumbSource, thumbUpstreamOk } from '@/lib/thumb'
import { withImageSlot } from '@/lib/image-slots'

export const runtime = 'nodejs'

/**
 * Resizes a Firebase meal photo on the server. The originals are phone
 * photos of several hundred kilobytes; a grid tile needs a tenth of that.
 * Only objects in this project's storage bucket are accepted (lib/thumb.ts),
 * the result is WebP, and it is cached for a year at the CDN and the browser
 * (originals never change: a new upload is a new URL). Any failure sends the
 * browser to the original rather than a broken image.
 *
 * Each unique URL costs a function run and a resize, and a page loads at most
 * a few dozen; a stream of unique URLs from one address is not a page. Past
 * the limit the browser is sent to the original, so nothing breaks and the
 * resize is what is withheld.
 */
const LIMIT = { burst: 120, perMinute: 120 }

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const u = thumbSource(searchParams.get('u') ?? '')
  const w = Number(searchParams.get('w'))
  if (!u || !THUMB_WIDTHS.includes(w as (typeof THUMB_WIDTHS)[number])) {
    return NextResponse.json({ error: 'Bad request.' }, { status: 400 })
  }
  if (WEBSITE_FIXTURES) return NextResponse.json({ error: "Remote thumbnails are disabled in website fixtures." }, { status: 503 })
  // one address per thumbnail; a relative Location, so the redirect never names the instance's internal host
  const canonical = canonicalThumbQuery(searchParams)
  if (canonical !== null) return new NextResponse(null, { status: 308, headers: { Location: `/api/thumb?${canonical}` } })
  if (rateLimited(request, 'thumb', LIMIT)) return NextResponse.redirect(u, 302)
  try {
    const out = await withImageSlot(async () => {
      // no-store: the resized result is CDN-cached for a year; keeping each 1-3 MB original in Next's
      // fetch cache filled Cloud Run's in-memory disk and drove the instances out of memory (RM20773).
      const upstream = await fetch(u, { cache: 'no-store' })
      if (!upstream.ok || !upstream.body || !thumbUpstreamOk(upstream.headers.get('content-type'), upstream.headers.get('content-length'))) {
        await upstream.body?.cancel()
        return null
      }
      const input = await readCapped(upstream.body, THUMB_MAX_BYTES)
      if (!input) return null
      const sharp = (await import('sharp')).default
      sharp.cache(false)   // libvips' operation cache only holds memory between one-off resizes
      return sharp(input, { limitInputPixels: THUMB_MAX_PIXELS }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()
    }, { maxWaitMs: 10_000 })
    if (!out) return NextResponse.redirect(u, 302)
    return new NextResponse(new Uint8Array(out), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    })
  } catch {
    return NextResponse.redirect(u, 302)
  }
}

/** The whole body, or null once it passes `max` bytes (the download is stopped there). */
async function readCapped(body: ReadableStream<Uint8Array>, max: number): Promise<Buffer | null> {
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) { await reader.cancel(); return null }
    parts.push(value)
  }
  return Buffer.concat(parts, size)
}
