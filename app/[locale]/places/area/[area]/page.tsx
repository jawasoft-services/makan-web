import { HOME_PREVIEW } from '@/lib/home-preview'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import Link from 'next/link'
import SiteSchema from '@/components/SiteSchema'
import BestOf from '@/components/places/BestOf'
import { groupByLetter } from '@/components/places/directory-groups'
import { em } from '@/components/site/text'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'
import { getAreaPage, getAreaPages, type AreaPage } from '@/lib/area-directory'
import { areaPageSchema, rankedListSchema } from '@/lib/area-pages'
import { getCityPage } from '@/lib/city-directory'
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/entity-schema'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { localizePath } from '@/i18n/paths'
import FunnelClose from '@/components/site/FunnelClose'
import HeroAsk from '@/components/site/HeroAsk'

/**
 * One area's restaurants (SEO wave 1, Devon approved the plan and the title and description, 13 Dec 2026): the
 * restaurants diners rank there, then every listed restaurant A to Z. Built from the hourly caches the city pages
 * read; an area under the floor (lib/area-pages.ts) returns 404 and stays out of the sitemap.
 */
export const revalidate = 3600
export const dynamicParams = true

interface Props {
  searchParams?: Promise<{ q?: string | string[]; view?: string | string[] }>
  params: Promise<{ locale: string; area: string }>
}

export async function generateStaticParams() {
  return (await getAreaPages()).map(page => ({ area: page.slug }))
}

async function copyFor(locale: string, page: AreaPage) {
  const t = await getTranslations({ locale, namespace: 'CityPage' })
  const vars = { city: page.name, count: page.places.length }
  return { t, title: t('bestMetaTitle', vars), description: t('bestMetaDescription', vars), intro: t('intro', vars) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, area: slug } = await params
  const page = await getAreaPage(slug, locale)
  if (!page) return {}
  const { title, description } = await copyFor(locale, page)
  return createPageMetadata({ title, description, path: `${locale === 'id' ? '/id' : ''}/places/area/${page.slug}`, locale })
}

export default async function AreaPlacesPage({ params, searchParams }: Props) {
  const { locale, area: slug } = await params
  setRequestLocale(locale)
  const page = await getAreaPage(slug, locale)
  if (!page) notFound()
  if (HOME_PREVIEW) {
    const { default: Explore } = await import('@/components/places/Explore')
    return <Explore locale={locale} searchParams={searchParams} scope={{
      name: page.name, path: '/places/area/' + page.slug, slugs: page.places.map(place => place.slug), parent: '/places/city/' + page.parent,
    }} />
  }
  const [{ t, title, description, intro }, parentPage, places, standingsT] = await Promise.all([
    copyFor(locale, page), getCityPage(page.parent, locale), getTranslations('Places'), getTranslations('Standings'),
  ])
  const parent = parentPage ? { slug: parentPage.slug, city: parentPage.city } : null
  const schema = areaPageSchema({ page, parent, locale, siteUrl: SITE_URL, websiteId: WEBSITE_ID, organizationId: ORGANIZATION_ID, title, description, crumb: t('crumb') })
  const bestSchema = rankedListSchema({ rows: page.ranked, name: standingsT('cityTitle', { city: page.name }), locale, siteUrl: SITE_URL })

  return <main id="main-content" className="sx">
    <SiteSchema locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(bestSchema) }} />

    <section className="ch doc-hero" aria-label={t('title', { city: page.name })}>
      <div className="wrap">
        <p className="pk-crumb" data-rise=""><Link href={localizePath(locale, '/places')}>{t('crumb')}</Link>
          {parent ? <> · <Link href={localizePath(locale, `/places/city/${parent.slug}`)}>{parent.city}</Link></> : null} · {page.name}</p>
        <h1 className="big xl" data-rise="" style={{ '--d': '.08s' } as React.CSSProperties}>{t.rich('titleRich', { city: page.name, em })}</h1>
        <p className="lede" data-rise="" style={{ '--d': '.16s', maxWidth: '46ch' } as React.CSSProperties}>{intro}</p>
        <HeroAsk locale={locale} surface="places-hero" />
      </div>
    </section>

    <section className="ch tight st-board pl-board" aria-label={standingsT('cityBoardLabel', { city: page.name })}>
      <div className="wrap">
        <BestOf rows={page.ranked} place={page.name} locale={locale} />
      </div>
    </section>

    <section className="ch doc-ch" aria-label={t('title', { city: page.name })}>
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
