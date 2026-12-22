import { getFullMenu, isMenuPlaceId } from '@/lib/full-menu'
import { rateLimited } from '@/lib/rate-limit'
import { WEBSITE_FIXTURES, fixtureMenuPdf } from '@/lib/website-fixtures'

/**
 * RM21300: a restaurant's full menu as a PDF. It is served from here, not linked on Storage, so search engines are told
 * not to list it and a menu that is hidden or removed stops opening within a minute. The address names one version, so what
 * a visitor opened is what "Report menu" reports.
 */
// A big menu is past what the CDN keeps (10 MB), so each open can be a full download.
const LIMIT = { burst: 10, perMinute: 5 }
const FETCH_MS = 15_000
// s-maxage: without it the CDN may go on serving a hidden menu while it fetches the answer that it is gone.
const MINUTE = 'public, max-age=60, s-maxage=60'
const ALWAYS = { 'X-Robots-Tag': 'noindex, nofollow' }

const refuse = (status: 404 | 429 | 503, cache: string) => new Response(null, { status, headers: { ...ALWAYS, 'Cache-Control': cache } })

export async function GET(request: Request, { params }: { params: Promise<{ placeId: string; version: string }> }) {
  const { placeId, version } = await params
  // One address per menu: a query string would make each request a new CDN entry, and a new download.
  if (!isMenuPlaceId(placeId) || new URL(request.url).search) return refuse(404, MINUTE)
  if (rateLimited(request, 'menu', LIMIT)) return refuse(429, 'no-store')
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), FETCH_MS)
  try {
    const menu = await getFullMenu(placeId)
    if (menu?.version !== version) return refuse(404, MINUTE)
    const file = WEBSITE_FIXTURES ? new Response(fixtureMenuPdf()) : await fetch(menu.pdfUrl, { cache: 'no-store', signal: abort.signal })
    if (!file.ok || !file.body) return refuse(503, 'no-store')
    return new Response(file.body, { headers: {
      ...ALWAYS,
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="menu.pdf"',
      'Cache-Control': MINUTE,
    } })
  } catch {
    return refuse(503, 'no-store')
  } finally {
    clearTimeout(timer)
  }
}
