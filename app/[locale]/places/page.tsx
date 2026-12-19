import { HOME_PREVIEW } from '@/lib/home-preview'
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import PlacesHero from '@/components/places/PlacesHero'
import RestaurantDirectory from '@/components/places/RestaurantDirectory'
import { getPlaceIndex } from '@/lib/place-directory'
import { getEatStandings } from '@/lib/eat-standings'
import { createPageMetadata } from '@/lib/site-metadata'
import { cityPages } from '@/lib/city-pages'
import { localizePath } from '@/i18n/paths'
import Link from 'next/link'
import FunnelClose from '@/components/site/FunnelClose'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'PlaceDirectory' })
  return createPageMetadata({ title: t('metaTitle'), description: t('metaDescription'), path: locale === 'id' ? '/id/places' : '/places', locale })
}

/** The place behind the hero photo (Devon's visit to Kendal Street Kitchen), found by its slug hash in the live index. */
const FEATURED_HASH = 'f7d46b'

/** RM20773: the approved prototype's directory page (strategy/website-direction-2026-11-25/site/places.html). */
export default async function PlacesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Promise<{ q?: string | string[]; view?: string | string[] }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  if (HOME_PREVIEW) {
    const { default: Explore } = await import('@/components/places/Explore')
    return <Explore locale={locale} searchParams={searchParams} />
  }
  const t = await getTranslations('PlaceDirectory')
  const cityT = await getTranslations('CityPage')
  const [places, standings] = await Promise.all([getPlaceIndex(), getEatStandings()])
  // The directory keeps its meal and matchup threshold. The sitemap also includes published orders.
  const matchupIds = new Set(standings.all.filter(row => row.matchups > 0).map(row => row.placeId))
  const entries = places.filter(place => place.indexable || matchupIds.has(place.placeId))
    .map(({ placeId, slug, name, city }) => ({ placeId, slug, name, city }))
    .sort((a, b) => a.name.localeCompare(b.name, locale === 'id' ? 'id-ID' : 'en-GB'))
  // City landing pages, largest first (lib/city-pages.ts), from the same index: no extra read.
  const cities = cityPages(places, matchupIds, locale)
  const found = places.find(place => place.hash === FEATURED_HASH) ?? places.find(place => /^kendal street kitchen$/i.test(place.name))
  const featured = found ? { slug: found.slug, name: found.name, city: found.city } : null
  return <main id="main-content" className="sx"><SiteSchema locale={locale} page={{
    path: '/places', type: 'CollectionPage', name: t('metaTitle'), description: t('metaDescription'), cities,
  }} />
    <PlacesHero locale={locale} featured={featured} />
    <section className="ch tight pl-dir" aria-label={t('search')}>
      <div className="wrap">
        {cities.length ? <nav className="pl-cities" aria-label={cityT('byCity')}><ul>{cities.map(city => <li key={city.slug}>
          <Link className="tlink" href={localizePath(locale, `/places/city/${city.slug}`)} prefetch={false}>{city.city}</Link>
        </li>)}</ul></nav> : null}
        {entries.length ? <RestaurantDirectory entries={entries} locale={locale} /> : <p className="lede">{t('unavailable')}</p>}
      </div>
    </section>
    <FunnelClose locale={locale} surface="places" />
  </main>
}
