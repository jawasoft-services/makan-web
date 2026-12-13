import { CITY_FLOOR, type PlaceIndexEntry, type StandingRow } from '@/lib/aggregates/types'
import { inAtoZ, isListed, type CityPagePlace } from '@/lib/city-pages'

/**
 * Area landing pages (/places/area/{slug}) for the neighbourhoods people search by name ("best restaurants in
 * Canggu"). Devon approved the plan on 13 Dec 2026 (SEO area and dish pages, wave 1): an area is a fixed box of
 * coordinates, and its page exists only while Makan's own data clears the floor below. Under it the URL is not
 * found and leaves the sitemap, the same rule city pages follow, so an area switches itself on as diners save
 * more meals there. Pure, so the page, the sitemap and the tests agree; the data comes from the hourly cached
 * place index, standings and public venue list.
 */

/** A page needs this many listed restaurants in the area... */
export const AREA_MIN_PLACES = 8
/** ...and this many of them ranked by diners (at or above the city floor of Eat or Yeet matchups). */
export const AREA_MIN_RANKED = 5

export interface AreaDef {
  slug: string
  /** The area's own name: a proper noun, the same in English and Bahasa. */
  name: string
  /** The city page slug this area sits in, for the crumb (shown only while that city page exists). */
  parent: string
  /** [south, north, west, east] in degrees. */
  box: readonly [number, number, number, number]
}

/**
 * The areas from the 13 Dec 2026 research. Ubud is not here: it already has its own city page
 * (/places/city/ubud-bali), so an area page would repeat it. Boxes are drawn round each area's centre and
 * checked against the restaurants Makan lists there.
 */
export const AREAS: readonly AreaDef[] = [
  { slug: 'canggu', name: 'Canggu', parent: 'kuta-utara-bali', box: [-8.665, -8.620, 115.115, 115.150] },
  { slug: 'seminyak', name: 'Seminyak', parent: 'kuta-utara-bali', box: [-8.695, -8.673, 115.150, 115.175] },
  { slug: 'soho', name: 'Soho', parent: 'london', box: [51.509, 51.517, -0.141, -0.128] },
  { slug: 'covent-garden', name: 'Covent Garden', parent: 'london', box: [51.508, 51.516, -0.128, -0.118] },
  { slug: 'mayfair', name: 'Mayfair', parent: 'london', box: [51.503, 51.515, -0.153, -0.140] },
  { slug: 'shoreditch', name: 'Shoreditch', parent: 'london', box: [51.519, 51.532, -0.086, -0.068] },
  { slug: 'blok-m', name: 'Blok M', parent: 'jakarta', box: [-6.252, -6.235, 106.792, 106.807] },
  { slug: 'senopati', name: 'Senopati', parent: 'jakarta', box: [-6.237, -6.222, 106.800, 106.818] },
  { slug: 'kemang', name: 'Kemang', parent: 'jakarta', box: [-6.278, -6.252, 106.806, 106.825] },
]

export type Coordinates = { lat: number | null; lng: number | null }

export interface AreaPage {
  slug: string
  name: string
  parent: string
  /** Every listed restaurant in the area, A to Z. */
  places: CityPagePlace[]
  /** The area's restaurants ranked by diners, best first: at or above the city floor, in standings order. */
  ranked: StandingRow[]
}

export function inBox(point: Coordinates | undefined, [south, north, west, east]: AreaDef['box']): boolean {
  return Boolean(point) && typeof point!.lat === 'number' && typeof point!.lng === 'number'
    && point!.lat >= south && point!.lat <= north && point!.lng >= west && point!.lng <= east
}

/**
 * The areas that clear the floor, each list A to Z in the reader's language. `coordinates` maps a place id to
 * where it is; `standingsAll` is the standings' `all`, already in rank order (by Eat rate).
 */
export function areaPages(
  index: readonly PlaceIndexEntry[],
  coordinates: ReadonlyMap<string, Coordinates>,
  standingsAll: readonly StandingRow[],
  locale = 'en',
  areas: readonly AreaDef[] = AREAS,
): AreaPage[] {
  const collator = new Intl.Collator(locale === 'id' ? 'id-ID' : 'en-GB')
  const matchupIds = new Set(standingsAll.filter(row => row.matchups > 0).map(row => row.placeId))
  const pages: AreaPage[] = []
  for (const area of areas) {
    const inArea = index.filter(entry => isListed(entry, matchupIds) && inBox(coordinates.get(entry.placeId), area.box))
    // The ranked list keeps every listed place, as the city board does; the A to Z only those with public meals.
    const places = inArea.filter(entry => inAtoZ(entry, matchupIds))
      .map(entry => ({ placeId: entry.placeId, slug: entry.slug, name: entry.name, meals: entry.meals }))
    const listed = new Set(inArea.map(place => place.placeId))
    const ranked = standingsAll.filter(row => row.matchups >= CITY_FLOOR && listed.has(row.placeId))
    if (places.length < AREA_MIN_PLACES || ranked.length < AREA_MIN_RANKED) continue
    pages.push({ slug: area.slug, name: area.name, parent: area.parent, places: places.sort((a, b) => collator.compare(a.name, b.name)), ranked })
  }
  return pages
}

/** The ranked list's JSON-LD: an ItemList in rank order, each item the restaurant page's own @id. */
export function rankedListSchema({ rows, name, locale, siteUrl }: { rows: readonly StandingRow[]; name: string; locale: string; siteUrl: string }) {
  const prefix = locale === 'id' ? '/id' : ''
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    itemListOrder: 'https://schema.org/ItemListOrderDescending',
    numberOfItems: rows.length,
    itemListElement: rows.map((row, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${siteUrl}${prefix}/places/${row.slug}`,
      item: { '@id': `${siteUrl}/places/${row.slug}#restaurant`, name: row.name },
    })),
  }
}

export interface AreaPageSchemaInput {
  page: AreaPage
  parent: { slug: string; city: string } | null
  locale: string
  siteUrl: string
  websiteId: string
  organizationId: string
  title: string
  description: string
  crumb: string
}

/** CollectionPage + ItemList of the area's restaurants A to Z, the same shape as a city page's. */
export function areaPageSchema({ page, parent, locale, siteUrl, websiteId, organizationId, title, description, crumb }: AreaPageSchemaInput) {
  const prefix = locale === 'id' ? '/id' : ''
  const pageUrl = `${siteUrl}${prefix}/places/area/${page.slug}`
  const crumbs = [
    { name: crumb, item: `${siteUrl}${prefix}/places` },
    ...(parent ? [{ name: parent.city, item: `${siteUrl}${prefix}/places/city/${parent.slug}` }] : []),
    { name: page.name, item: pageUrl },
  ]
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': pageUrl,
    url: pageUrl,
    name: title,
    description,
    inLanguage: locale === 'id' ? 'id' : 'en',
    isPartOf: { '@id': websiteId },
    publisher: { '@id': organizationId },
    about: { '@type': 'Place', name: page.name },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
    },
    mainEntity: {
      '@type': 'ItemList',
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      numberOfItems: page.places.length,
      itemListElement: page.places.map((place, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${siteUrl}${prefix}/places/${place.slug}`,
        item: { '@id': `${siteUrl}/places/${place.slug}#restaurant`, name: place.name },
      })),
    },
  }
}
