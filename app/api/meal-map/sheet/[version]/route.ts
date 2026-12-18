import { getMealMap } from '@/lib/meal-map-data'
import { mealMapSheet, sheetIds, sheetVersion } from '@/lib/meal-map-sheet'

export const runtime = 'nodejs'

/**
 * /api/meal-map/sheet/<version>.webp — every map pin's photo on one small sheet (lib/meal-map-sheet.ts). Only the
 * current version is made: an old or made-up version is a 404, so the address cannot be used to start builds.
 * A made sheet never changes, so the CDN keeps it for a day.
 */
export async function GET(request: Request, { params }: { params: Promise<{ version: string }> }) {
  const { version } = await params
  const gone = new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } })
  if (new URL(request.url).search || !/^[0-9a-f]{16}\.webp$/.test(version)) return gone
  const map = await getMealMap()
  if (!map) return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } })
  const ids = sheetIds(map)
  if (`${sheetVersion(ids)}.webp` !== version) return gone
  const sheet = await mealMapSheet(ids)
  if (!sheet) return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } })
  return new Response(new Uint8Array(sheet), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400, immutable',
      'X-Robots-Tag': 'noindex',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
}
