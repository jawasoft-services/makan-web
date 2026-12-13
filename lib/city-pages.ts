import { slugify } from '@/lib/slug'
import type { PlaceIndexEntry } from '@/lib/aggregates/types'

/**
 * City landing pages (/places/city/{slug}): every restaurant page the directory lists in one city,
 * grouped by the city label the restaurant already shows. Pure, so the page, the sitemap and the
 * links all agree on which cities have a page; the data comes from the hourly cached place index.
 */

/** Devon, 29 Nov 2026: a city gets a page from four listed restaurants, with no separate meal floor. */
export const CITY_PAGE_MIN_PLACES = 4

/**
 * Areas inside a city label that people search for by name, each from the Google addresses
 * stored in lib/data/place-cities.json (Devon approved the Kuta Utara line on 29 Nov 2026).
 * The value is the message key under CityPage.areas.
 */
export const CITY_AREAS: Record<string, 'kutaUtara'> = { 'kuta-utara-bali': 'kutaUtara' }

export interface CityPagePlace {
  placeId: string
  slug: string
  name: string
  meals: number
}

export interface CityPage {
  /** The same slug the standings city page uses for this label. */
  slug: string
  city: string
  /** A to Z. */
  places: CityPagePlace[]
}

/** The directory's rule for a listed restaurant: worth a search result, or in at least one matchup. */
export function isListed(entry: Pick<PlaceIndexEntry, 'placeId' | 'indexable'>, matchupIds: ReadonlySet<string>): boolean {
  return entry.indexable || matchupIds.has(entry.placeId)
}

/**
 * A city or area page's A to Z: listed, with at least one public meal, so "{count} restaurants … with meals shared"
 * stays true. A place in matchups whose meals are all private keeps its standings row and its own page (13 Dec 2026).
 */
export function inAtoZ(entry: Pick<PlaceIndexEntry, 'placeId' | 'indexable' | 'meals'>, matchupIds: ReadonlySet<string>): boolean {
  return entry.meals > 0 && isListed(entry, matchupIds)
}

/** A city label's slug, or null when the label has no letters a URL can carry (a city in another script). */
export function citySlug(city: string): string | null {
  const slug = slugify(city)
  return slug === 'place' && city.trim().toLowerCase() !== 'place' ? null : slug
}

/** The qualifying city pages, largest first, each list A to Z in the reader's language. */
export function cityPages(index: readonly PlaceIndexEntry[], matchupIds: ReadonlySet<string>, locale = 'en'): CityPage[] {
  const collator = new Intl.Collator(locale === 'id' ? 'id-ID' : 'en-GB')
  const groups = new Map<string, { labels: Map<string, number>; places: CityPagePlace[] }>()
  for (const entry of index) {
    const city = entry.city?.trim()
    if (!city || !inAtoZ(entry, matchupIds)) continue
    const slug = citySlug(city)
    if (!slug) continue
    const group = groups.get(slug) ?? { labels: new Map<string, number>(), places: [] as CityPagePlace[] }
    group.labels.set(city, (group.labels.get(city) ?? 0) + 1)
    group.places.push({ placeId: entry.placeId, slug: entry.slug, name: entry.name, meals: entry.meals })
    groups.set(slug, group)
  }
  const pages: CityPage[] = []
  // Array.from, not for…of over the Map: some source tests transpile this file for ES5.
  for (const [slug, group] of Array.from(groups.entries())) {
    if (group.places.length < CITY_PAGE_MIN_PLACES) continue
    // Two spellings of one slug (rare): show the one most restaurants carry.
    const city = Array.from(group.labels.entries()).sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))[0][0]
    pages.push({ slug, city, places: group.places.sort((a, b) => collator.compare(a.name, b.name)) })
  }
  return pages.sort((a, b) => b.places.length - a.places.length || collator.compare(a.city, b.city))
}

export interface CityPageSchemaInput {
  page: CityPage
  locale: string
  siteUrl: string
  websiteId: string
  organizationId: string
  title: string
  description: string
  crumb: string
}

/** CollectionPage + ItemList of the restaurants, referencing the Restaurant nodes their own pages declare. */
export function cityPageSchema({ page, locale, siteUrl, websiteId, organizationId, title, description, crumb }: CityPageSchemaInput) {
  const prefix = locale === 'id' ? '/id' : ''
  const pageUrl = `${siteUrl}${prefix}/places/city/${page.slug}`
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
    about: { '@type': 'Place', name: page.city },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: crumb, item: `${siteUrl}${prefix}/places` },
        { '@type': 'ListItem', position: 2, name: page.city, item: pageUrl },
      ],
    },
    mainEntity: {
      '@type': 'ItemList',
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      numberOfItems: page.places.length,
      itemListElement: page.places.map((place, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${siteUrl}${prefix}/places/${place.slug}`,
        // The restaurant page's own @id (English URL in every language), so the two merge.
        item: { '@id': `${siteUrl}/places/${place.slug}#restaurant`, name: place.name },
      })),
    },
  }
}
