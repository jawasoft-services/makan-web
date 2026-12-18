import Image from 'next/image'
import StaticPicture from '@/components/StaticPicture'
import { getReview } from '@/lib/reviews'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import HomeSearch from '@/components/home/regular/HomeSearch'
import PlacesMap from '@/components/map/PlacesMap'
import { previewPath } from '@/i18n/preview-paths'
import { localizePath } from '@/i18n/paths'
import { discoveryData } from '@/lib/home-discovery-data'
import { discoveryMatches, resultPath, type DiscoveryPick } from '@/lib/home-discovery-search'
import { mealPhotoUrl } from '@/lib/photo'
import styles from './Discovery.module.css'

type Params = Promise<{ q?: string | string[]; view?: string | string[] }>
type Scope = { name: string; path: string; slugs: string[]; parent?: string; standingsPath?: string }

export default async function Explore({ locale, searchParams, scope }: {
  locale: string
  searchParams?: Params
  scope?: Scope
}) {
  const [t, { search, bySlug }, params] = await Promise.all([
    getTranslations({ locale }), discoveryData(locale), searchParams,
  ])
  const raw = Array.isArray(params?.q) ? params.q[0] : params?.q
  const query = (raw ?? '').slice(0, 120)
  const map = params?.view === 'map'
  const route = (href: string) => localizePath(locale, href)
  const path = route(scope?.path ?? '/places')
  const matches = discoveryMatches(search, query)
  const local = new Set(scope?.slugs)
  const rows = scope ? matches.picks.filter(item => local.has(item.slug)) : matches.picks
  const areas = matches.destinations.filter(d => d.kind !== 'guide' && d.path !== scope?.path &&
    (!scope || (d.path === scope.parent || rows.some(r => r.area?.includes(d.label)))))
  const guides = matches.destinations.filter(d => d.kind === 'guide' && (!scope || rows.some(r => r.name === d.label)))
  const parent = areas.find(area => area.path === scope?.parent)
  const wider = parent ? matches.picks.filter(p => !local.has(p.slug) && p.city === parent.label) : []
  const markers = rows.flatMap(item => {
    const place = bySlug.get(item.slug)
    if (!place || place.lat === null || place.lng === null) return []
    return [{
      slug: item.slug, name: item.name, lat: place.lat, lng: place.lng, line: item.dish,
      href: route('/places/' + item.slug),
    }]
  })

  const featured = rows.filter(row => row.meal || row.dish)
  const more = rows.filter(row => !row.meal && !row.dish)
  function grid(items: DiscoveryPick[]) {
    const compact = items.every(item => !item.meal)
    return <ul className={compact ? styles.list : styles.grid}>{items.map(({ slug, name, dish, meal, city, cuisine }, i) => (
      <li key={slug}>
        <Link href={route('/places/' + slug)} prefetch={false}>
          {meal && <Image src={mealPhotoUrl(meal, 720)} alt="" width={720} height={540}
            unoptimized loading={i === 0 && !map ? 'eager' : 'lazy'} />}
          <strong>{dish || name}</strong>
          {dish && <span>{name}</span>}
          <small>{[city, dish ? t('Redesign.widget.rulesTitle') + ' · ' + t('Agr.cr.example') : cuisine?.[0]].filter(Boolean).join(' · ')}</small>
        </Link>
      </li>
    ))}</ul>
  }

  const morePlaces = more.length > 0 && <section className={styles.more} data-nosnippet="">
    <h2>{t('Redesign.places')} · {t('Agr.cr.example')}</h2>
    {grid(more)}
  </section>
  const em = (chunks: React.ReactNode) => <em>{chunks}</em>
  return <main id="main-content" data-flow="discovery" className={styles.page}>
    <SiteSchema locale={locale} />
    <div className={styles.wrap}>
      {scope && <Link className={styles.link} href={route('/places')}>{t('Redesign.places')}</Link>}
      <h1>{scope ? t.rich('CityPage.titleRich', { city: scope.name, em }) : t.rich('PlaceDirectory.titleRich', { em })}</h1>
      <div className={styles.search}>
        <HomeSearch key={query} locale={locale} initialQuery={query} directoryPath={scope?.path} map={map} {...search} picks={scope ? search.picks.filter(item => local.has(item.slug)) : search.picks} />
      </div>
      <div className={styles.tools}>
        {areas.map(a => <Link key={a.path} href={resultPath(route(a.path), query, map)} prefetch={false}>{a.label}</Link>)}
        {query.trim() && <Link href={resultPath(path, '', map)}>{t('PlaceDirectory.clear')}</Link>}
        {!!markers.length && <Link className={styles.toggle} href={resultPath(path, query, !map)} scroll={false}
          aria-current={map ? 'page' : undefined}>{map ? t('Redesign.places') : t('Home.Showcase.mapLabel')}</Link>}
      </div>
      {map && !!markers.length && <PlacesMap markers={markers} className={styles.map} label={t('Home.Showcase.mapLabel')} />}
      {featured.length > 0 && grid(featured)}
      {rows.length === 0 && (guides.length === 0 || search.unavailable) && <div className={styles.empty}>
        <p role="status">{t(search.unavailable ? 'PlaceDirectory.unavailable' : 'PlaceDirectory.empty')}</p>
        <a className={styles.link} href={route('/app')}>{t('Places.postMeal')}</a>
        <p>{t('Partner.findCant')}{' '}
          <Link className={styles.link} href={resultPath(route('/partner'), query) + '#enquire'}>{t('Partner.findCantCta')}</Link>
        </p>
      </div>}
      {(query.trim() || scope) && morePlaces}
      {parent && wider.length > 0 && <section className={styles.section}>
        <h2><Link href={route(parent.path)}>{t('CityPage.link', { city: parent.label })}</Link></h2>
        {grid(wider)}
      </section>}
      {guides.length > 0 && <section className={styles.section}>
        <h2><a href={route('/blog')} hrefLang="en">{t('Redesign.blog')}</a></h2>
        <ul className={styles.grid}>{guides.map(item => {
          // An editorial visit is separate from an order. Pick a different
          // plate for the article if the venue already has a photo above.
          const review = getReview(item.path.split('/').pop()!)
          const lead = featured.some(row => row.name === item.label && row.meal)
          const meal = review?.meals.find((m, i) => m.photo && (!lead || i > 0))
          return <li key={item.path}><a href={route(item.path)} hrefLang="en">
            {meal?.photo && <StaticPicture basePath={meal.photo.replace('/blog/', '/static-images/v1/blog/').replace(/\.[^.]+$/, '')}
              widths={[480, 900, 1400]} width={720} height={540} sizes="(max-width:820px) 44vw, 362px"
              alt={meal.alt} loading="lazy" />}
            <strong>{item.label}</strong><small>{review?.restaurant.locality} · @ridorichard</small>
          </a></li>
        })}</ul>
      </section>}
      {!query.trim() && !scope && morePlaces}
      <nav className={styles.links} aria-label={t('Nav.howItWorks')}>
        <Link href={route('/maitre-d')}>{t('Redesign.widget.rulesTitle')}</Link>
        <Link href={previewPath(locale, '/how-it-works')}>{t('Nav.howItWorks')}</Link>
        <Link href={route(scope?.standingsPath ?? '/standings')}>{t('Nav.standings')}</Link>
        <Link href={route('/partner')}>{t('Nav.restaurants')}</Link>
      </nav>
    </div>
  </main>
}
