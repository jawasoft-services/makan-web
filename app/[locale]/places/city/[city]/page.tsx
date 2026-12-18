import { HOME_PREVIEW } from '@/lib/home-preview'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import Link from 'next/link'
import SiteSchema from '@/components/SiteSchema'
import { groupByLetter } from '@/components/places/directory-groups'
import { em } from '@/components/site/text'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import { getCityPage, getCityPages, type CityPage } from '@/lib/city-directory'
import { CITY_AREAS, cityPageSchema } from '@/lib/city-pages'
import { getEatStandings, type EatStandings } from '@/lib/eat-standings'
import BestOf from '@/components/places/BestOf'
import { rankedListSchema } from '@/lib/area-pages'
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/entity-schema'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { localizePath } from '@/i18n/paths'
import FunnelClose from '@/components/site/FunnelClose'
import HeroAsk from '@/components/site/HeroAsk'

/**
 * One city's restaurant pages, A to Z (Devon approved the plan and copy, 29 Nov 2026): a landing page
 * for "restaurants in {city}" searches. Built from the hourly cached place index; a city that falls
 * under the floor (lib/city-pages.ts) returns 404 and leaves the sitemap.
 */
export const revalidate = 3600
export const dynamicParams = true

interface Props {
  searchParams?: Promise<{ q?: string | string[]; view?: string | string[] }>
  params: Promise<{ locale: string; city: string }>
}

export async function generateStaticParams() {
  return (await getCityPages()).map(page => ({ city: page.slug }))
}

/** How many of a city's ranked restaurants the best-of block shows; the standings page has the rest. */
const BEST_OF_ROWS = 5

/** A city with a standings page gets the best-of title and description (Devon approved the text, 13 Dec 2026). */
async function copyFor(locale: string, page: CityPage, standings: EatStandings) {
  const t = await getTranslations({ locale, namespace: 'CityPage' })
  const area = CITY_AREAS[page.slug]
  const withArea = (text: string) => area ? `${text} ${t(`areas.${area}`)}` : text
  const vars = { city: page.city, count: page.places.length }
  const ranked = standings.cities.some(city => city.slug === page.slug)
  return {
    t,
    title: t(ranked ? 'bestMetaTitle' : 'metaTitle', vars),
    description: ranked ? t('bestMetaDescription', vars) : withArea(t('metaDescription', vars)),
    intro: withArea(t('intro', vars)),
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, city: slug } = await params
  const [page, standings] = await Promise.all([getCityPage(slug, locale), getEatStandings()])
  if (!page) return {}
  const { title, description } = await copyFor(locale, page, standings)
  return createPageMetadata({ title, description, path: `${locale === 'id' ? '/id' : ''}/places/city/${page.slug}`, locale })
}

export default async function CityPlacesPage({ params, searchParams }: Props) {
  const { locale, city: slug } = await params
  setRequestLocale(locale)
  const [page, standings] = await Promise.all([getCityPage(slug, locale), getEatStandings()])
  if (!page) notFound()
  if (HOME_PREVIEW) {
    const { default: Explore } = await import('@/components/places/Explore')
    return <Explore locale={locale} searchParams={searchParams} scope={{
      standingsPath: standings.cities.some(c => c.slug === page.slug) ? '/standings/' + page.slug : undefined,
      name: page.city, path: '/places/city/' + page.slug, slugs: page.places.map(place => place.slug),
    }} />
  }
  const { t, title, description, intro } = await copyFor(locale, page, standings)
  const places = await getTranslations('Places')
  const standingsT = await getTranslations('Standings')
  const standingsCity = standings.cities.find(city => city.slug === page.slug)
  const best = standingsCity ? standingsCity.rows.slice(0, BEST_OF_ROWS) : []
  const bestSchema = best.length ? rankedListSchema({ rows: best, name: standingsT('cityTitle', { city: page.city }), locale, siteUrl: SITE_URL }) : null
  const schema = cityPageSchema({ page, locale, siteUrl: SITE_URL, websiteId: WEBSITE_ID, organizationId: ORGANIZATION_ID, title, description, crumb: t('crumb') })

  return <main id="main-content" className="sx">
    <SiteSchema locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
    {bestSchema ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(bestSchema) }} /> : null}

    <section className="ch doc-hero" aria-label={t('title', { city: page.city })}>
      <div className="wrap">
        <p className="pk-crumb" data-rise=""><Link href={localizePath(locale, '/places')}>{t('crumb')}</Link> · {page.city}</p>
        <h1 className="big xl" data-rise="" style={{ '--d': '.08s' } as React.CSSProperties}>{t.rich('titleRich', { city: page.city, em })}</h1>
        <p className="lede" data-rise="" style={{ '--d': '.16s', maxWidth: '46ch' } as React.CSSProperties}>{intro}</p>
        <HeroAsk locale={locale} surface="places-hero" />
      </div>
    </section>

    {standingsCity && best.length ? <section className="ch tight st-board pl-board" aria-label={standingsT('cityBoardLabel', { city: page.city })}>
      <div className="wrap">
        <BestOf rows={best} place={page.city} locale={locale} href={localizePath(locale, `/standings/${standingsCity.slug}`)} />
      </div>
    </section> : null}

    <section className="ch doc-ch" aria-label={t('title', { city: page.city })}>
      <div className="wrap">
        <div className="dir">{groupByLetter(page.places).map(group => <div className="dir-g" key={group.letter}>
          <p className="band">{group.letter}</p>
          <ul className="rows">{group.rows.map(place => <li key={place.placeId}>
            <Link href={localizePath(locale, `/places/${place.slug}`)} prefetch={false}><strong>{place.name}</strong><span>{places('mealsShort', { count: place.meals })}</span></Link>
          </li>)}</ul>
        </div>)}</div>
      </div>
    </section>
    <FunnelClose locale={locale} surface="places" />
  </main>
}
