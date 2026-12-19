import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import Link from 'next/link'
import SiteSchema from '@/components/SiteSchema'
import StandingsTable from '@/components/standings/StandingsTable'
import { getStandingsPhotos } from '@/components/standings/standings-photos'
import { em } from '@/components/site/text'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/entity-schema'
import { CITY_FLOOR, getCityStanding, getEatStandings, getEatStandingsSnapshot } from '@/lib/eat-standings'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { countryCode } from '@/lib/country-code'
import { localizePath } from '@/i18n/paths'
import { getCityPage } from '@/lib/city-directory'
import FunnelClose from '@/components/site/FunnelClose'
import HeroAsk from '@/components/site/HeroAsk'

// One city, the same rule, a smaller pool: ranked from CITY_FLOOR matchups.
export const revalidate = 3600
export const dynamicParams = true

interface Props {
  params: Promise<{ locale: string; city: string }>
}

function searchDescription(locale: string, city: string, country: string) {
  return locale === 'id'
    ? `Peringkat restoran di ${city}, ${country}, berdasarkan persentase kemenangan dalam Eat or Yeet. Restoran perlu minimal ${CITY_FLOOR} pertandingan.`
    : `Restaurants in ${city}, ${country}, ranked by Eat rate, the percentage of Eat or Yeet matchups they win. Each has at least ${CITY_FLOOR} matchups.`
}

export async function generateStaticParams() {
  const standings = await getEatStandings()
  return standings.cities.map((c) => ({ city: c.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, city: slug } = await params
  const found = await getCityStanding(slug)
  if (!found) return {}
  const t = await getTranslations({ locale, namespace: 'Standings' })
  const { city } = found
  const path = `${locale === 'id' ? '/id' : ''}/standings/${city.slug}`
  const metadata = createPageMetadata({
    title: t('cityMetaTitle', { city: city.city }),
    description: t('cityMetaDescription', { city: city.city, country: city.country, floor: CITY_FLOOR }),
    path,
    locale,
    image: `${SITE_URL}${path}/opengraph-image`,
  })
  return { ...metadata, description: searchDescription(locale, city.city, city.country) }
}

export default async function CityStandingsPage({ params }: Props) {
  const { locale, city: slug } = await params
  setRequestLocale(locale)
  const { standings, checkedAt } = await getEatStandingsSnapshot()
  const city = standings.cities.find((candidate) => candidate.slug === slug)
  if (!city) notFound()
  const t = await getTranslations('Standings')
  const dayMonthYear = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const computedAt = standings.computedAt ? new Date(standings.computedAt) : new Date()
  const prefix = locale === 'id' ? '/id' : ''
  const pageUrl = `${SITE_URL}${prefix}/standings/${city.slug}`
  const columns = { rate: t('colRate'), eats: t('colEats'), yeets: t('colYeets') }
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': pageUrl,
    url: pageUrl,
    isPartOf: { '@id': WEBSITE_ID },
    publisher: { '@id': ORGANIZATION_ID },
    name: t('cityMetaTitle', { city: city.city }),
    description: searchDescription(locale, city.city, city.country),
    dateModified: standings.computedAt || undefined,
    inLanguage: locale === 'id' ? 'id' : 'en',
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t('eyebrow'), item: `${SITE_URL}${prefix}/standings` },
        { '@type': 'ListItem', position: 2, name: city.city, item: pageUrl },
      ],
    },
    mainEntity: {
      '@type': 'ItemList',
      name: t('cityTitle', { city: city.city }),
      itemListOrder: 'https://schema.org/ItemListOrderDescending',
      numberOfItems: city.rows.length,
      itemListElement: city.rows.map((row, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${SITE_URL}${prefix}/places/${row.slug}`,
        description: `${columns.rate} ${Math.round(row.eatRate * 100)}%, ${row.eats} ${columns.eats}, ${row.yeets} ${columns.yeets}, ${row.matchups} ${locale === 'id' ? 'pertandingan' : 'matchups'}`,
        item: {
          '@type': 'Restaurant',
          '@id': `${SITE_URL}/places/${row.slug}#restaurant`,
          name: row.name,
          url: `${SITE_URL}${prefix}/places/${row.slug}`,
          address: { '@type': 'PostalAddress', addressLocality: city.city, addressCountry: countryCode(city.country) },
        },
      })),
    },
  }

  const dir = await getTranslations('PlaceDirectory')
  const cityT = await getTranslations('CityPage')
  const cityPage = await getCityPage(city.slug)
  const photos = await getStandingsPhotos(city.rows.map(r => r.placeId))
  const labels = {
    find: t('find'),
    shownOne: dir('results', { count: 1 }),
    shownOther: dir('results', { count: 2 }),
    colRank: t('colRank'),
    restaurant: t('colRestaurant'),
    rate: columns.rate,
    since: t('colSince'),
    eats: columns.eats,
    yeets: columns.yeets,
    none: dir('empty'),
    clear: dir('clear'),
  }

  // RM20773: the approved prototype's city page (strategy/website-direction-2026-11-25/site/standings-london.html).
  return (
    <main id="main-content" className="sx">
      <SiteSchema locale={locale} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />

      <section className="ch st-hero" aria-label={t('cityTitle', { city: city.city })}>
        <div className="wrap">
          <h1 className="big xl" data-rise="">{t.rich('cityTitleRich', { city: city.city, em })}</h1>
          <p className="lede" data-rise="" style={{ '--d': '.12s', maxWidth: '46ch' } as React.CSSProperties}>{t('cityIntro', { city: city.city, floor: CITY_FLOOR })}</p>
          <HeroAsk locale={locale} surface="standings-hero" />
        </div>
      </section>

      <section className="ch tight st-board" id="standings" aria-label={t('cityBoardLabel', { city: city.city })}>
        <div className="wrap">
          <StandingsTable rows={city.rows} locale={locale} labels={labels} showWhere caption={t('cityTitle', { city: city.city })} photos={photos.thumbs} />
          <p className="small fresh" data-rise="">
            <time dateTime={computedAt.toISOString()}>{t('scoresChangedOn', { date: dayMonthYear.format(computedAt) })}</time>{' '}
            {checkedAt ? <time dateTime={checkedAt}>{t('checkedOn', { date: dayMonthYear.format(new Date(checkedAt)) })}</time> : t('checkUnavailable')}
          </p>
        </div>
      </section>

      <section className="ch peach st-how" aria-label={t('howTitle')}>
        <div className="wrap split">
          <h2 className="big" data-rise="">{t('howTitle')}</h2>
          <div>
            <ul className="steps">
              {(['how1', 'how2', 'cityHow', 'how4'] as const).map(k => <li key={k} data-read="" {...(k === 'cityHow' ? { 'data-stop': '' } : {})}>{t(k, { floor: CITY_FLOOR, city: city.city })}</li>)}
            </ul>
            <div className="btns">
              <Link className="btn ink" href={localizePath(locale, '/standings')}>{t('allStandings')}</Link>
              {cityPage ? <Link className="btn line" href={localizePath(locale, `/places/city/${cityPage.slug}`)}>{cityT('link', { city: cityPage.city })}</Link> : null}
              <Link className="btn line" href={localizePath(locale, '/partner')}>{t('partnerCta')}</Link>
            </div>
          </div>
        </div>
      </section>
      <FunnelClose locale={locale} surface="standings" tone="cream" />
    </main>
  )
}
