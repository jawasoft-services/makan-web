/**
 * Retired (website photo protection; Devon, 2 Dec 2026). /api/thumb?u=<address> carried the original
 * photo's Firebase Storage address and download token in every page, and sent the browser to the original
 * when a resize failed. Photos are now served by meal id at /api/photo (lib/photo.ts). Old links answer
 * 410 Gone: nothing is fetched, resized or redirected.
 */
export function GET() {
  return new Response(null, { status: 410, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'X-Robots-Tag': 'noindex' } })
}
