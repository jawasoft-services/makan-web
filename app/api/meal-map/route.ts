import { getMealMap } from '@/lib/meal-map-data'
import { mealMapSheet, SHEET_TILE, sheetColumns, sheetIds, sheetVersion } from '@/lib/meal-map-sheet'

/**
 * Pins for the homepage's Apple Maps phone (lib/meal-map-data.ts has the rules). Fetched only when that phone nears
 * the screen. The data changes once a day; the CDN keeps a copy for an hour. 503 when the read failed: the page then
 * keeps its drawn map.
 */
export const revalidate = 3600

export async function GET() {
  const map = await getMealMap()
  if (!map) return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  // The pins' photos on one sheet (lib/meal-map-sheet.ts), in the order the venues carry them.
  const ids = sheetIds(map)
  // Start making the sheet now, so it is ready (or nearly) when the phone asks for it a moment later.
  if (ids.length) void mealMapSheet(ids)
  const sheet = ids.length ? { src: `/api/meal-map/sheet/${sheetVersion(ids)}.webp`, cols: sheetColumns(ids.length), tile: SHEET_TILE } : null
  return Response.json({ ...map, sheet }, { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } })
}
