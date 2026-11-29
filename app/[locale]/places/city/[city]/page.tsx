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
import { getEatStandings } from '@/lib/eat-standings'
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/entity-schema'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { localizePath } from '@/i18n/paths'

/**
 * One city's restaurant pages, A to Z (Devon approved the plan and copy, 29 Nov 2026): a landing page
 * for "restaurants in {city}" searches. Built from the hourly cached place index; a city that falls
 * under the floor (lib/city-pages.ts) returns 404 and leaves the sitemap.
 */
export const revalidate = 3600
export const dynamicParams = true

interface Props {
  params: Promise<{ locale: string; city: string }>
}

export async function generateStaticParams() {
  return (await getCityPages()).map(page => ({ city: page.slug }))
}

async function copyFor(locale: string, page: CityPage) {
  const t = await getTranslations({ locale, namespace: 'CityPage' })
  const area = CITY_AREAS[page.slug]
  const withArea = (text: string) => area ? `${text} ${t(`areas.${area}`)}` : text
  const vars = { city: page.city, count: page.places.length }
  return {
    t,
    title: t('metaTitle', vars),
    description: withArea(t('metaDescription', vars)),
    intro: withArea(t('intro', vars)),
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, city: slug } = await params
  const page = await getCityPage(slug, locale)
  if (!page) return {}
  const { title, description } = await copyFor(locale, page)
  return createPageMetadata({ title, description, path: `${locale === 'id' ? '/id' : ''}/places/city/${page.slug}`, locale })
}

export default async function CityPlacesPage({ params }: Props) {
  const { locale, city: slug } = await params
  setRequestLocale(locale)
  const [page, standings] = await Promise.all([getCityPage(slug, locale), getEatStandings()])
  if (!page) notFound()
  const { t, title, description, intro } = await copyFor(locale, page)
  const places = await getTranslations('Places')
  const standingsT = await getTranslations('Standings')
  const standingsCity = standings.cities.find(city => city.slug === page.slug)
  const schema = cityPageSchema({ page, locale, siteUrl: SITE_URL, websiteId: WEBSITE_ID, organizationId: ORGANIZATION_ID, title, description, crumb: t('crumb') })

  return <main id="main-content" className="sx">
    <SiteSchema locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />

    <section className="ch doc-hero" aria-label={t('title', { city: page.city })}>
      <div className="wrap">
        <p className="pk-crumb" data-rise=""><Link href={localizePath(locale, '/places')}>{t('crumb')}</Link> · {page.city}</p>
        <h1 className="big xl" data-rise="" style={{ '--d': '.08s' } as React.CSSProperties}>{t.rich('titleRich', { city: page.city, em })}</h1>
        <p className="lede" data-rise="" style={{ '--d': '.16s', maxWidth: '46ch' } as React.CSSProperties}>{intro}</p>
      </div>
    </section>

    <section className="ch doc-ch" aria-label={t('title', { city: page.city })}>
      <div className="wrap">
        <div className="dir">{groupByLetter(page.places).map(group => <div className="dir-g" key={group.letter}>
          <p className="band">{group.letter}</p>
          <ul className="rows">{group.rows.map(place => <li key={place.placeId}>
            <Link href={localizePath(locale, `/places/${place.slug}`)} prefetch={false}><strong>{place.name}</strong><span>{places('mealsShort', { count: place.meals })}</span></Link>
          </li>)}</ul>
        </div>)}</div>
        {standingsCity ? <p className="pl-standings"><Link className="tlink" href={localizePath(locale, `/standings/${standingsCity.slug}`)}>{standingsT('cityTitle', { city: standingsCity.city })} →</Link></p> : null}
      </div>
    </section>
  </main>
}
