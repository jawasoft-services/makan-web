import Image from 'next/image'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import { localizePath } from '@/i18n/paths'
import { discoveryPhoto, discoveryReview } from '@/lib/home-discovery-data'
import type { MaitredPlaceState } from '@/lib/maitred'
import type { DirectoryPlace } from '@/lib/place-directory'
import { mealPhotoUrl } from '@/lib/photo'
import { isCleanCaption } from '@/lib/captions'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { getVerifiedMenuPrice } from '@/lib/verified-menu-price'
import DiscoverySearch from './DiscoverySearch'
import styles from './Discovery.module.css'

type Props = {
  locale: string
  place: DirectoryPlace
  state: MaitredPlaceState
  directionsUrl: string | null
  cityCrumb: { name: string; path: string } | null
  schema: unknown
}

export default async function Restaurant({ locale, place, state, directionsUrl, cityCrumb, schema }: Props) {
  const t = await getTranslations({ locale })
  const path = (href: string) => localizePath(locale, href)
  const { name, slug } = place
  const order = state.status === 'held' ? state.venue.notes.always.trim() : ''
  const price = order ? getVerifiedMenuPrice(slug, order) : null
  const meals = place.meals.filter(meal => discoveryPhoto(meal, place.placeId))
  const review = discoveryReview(slug)
  const meta = [place.address || place.where?.city, ...place.cuisine].filter(Boolean).join(' · ')
  const vacant = state.status === 'vacant'
  const last = name.lastIndexOf(' ')
  const title = last > 0 ? <>{name.slice(0, last)} <em>{name.slice(last + 1)}</em></> : <em>{name}</em>
  const location = <>
    {meta && <p className={styles.meta}>{meta}</p>}
    {directionsUrl && <a href={directionsUrl} className={styles.link} target="_blank" rel="noopener">{t('Places.directions')}</a>}
  </>

  return <main id="main-content" data-flow="discovery" className={styles.page}>
    <SiteSchema locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
    <div className={styles.wrap}>
      <nav className={styles.crumb} aria-label={t('CityPage.crumb')}>
        <Link href={path('/places')}>{t('Redesign.places')}</Link>
        {cityCrumb && <> · <Link href={path(cityCrumb.path)}>{cityCrumb.name}</Link></>}
      </nav>
      <div className={meals.length ? styles.split : undefined}>
        <div className={styles.intro}>
          <h1>{order ? locale === 'en' ? <>What should I <em>order</em> at {name}?</> :
            t('Places.whatToOrder', { name }) : title}</h1>
          {order ? <div id="what-to-order" className={styles.order}>
            <h2>{order}</h2>
            <details>
              <summary>
                <svg viewBox="0 0 35 27" width="23" height="18" aria-hidden="true">
                  <path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                {t('Places.maitredRegular')} · {t('Redesign.widget.rulesTitle')} · {t('Agr.cr.example')}
              </summary>
              <p>{t('Redesign.widget.rulesQualify')} {t('Redesign.widget.rulesHolder')}</p>
              <Link className={styles.link} href={path('/maitre-d')}>{t('Places.maitredHow')}</Link>
            </details>
            <p className={styles.meta}>{t('MaitredPage.definition')}</p>
            {price && <a href={price.menuUrl} className={styles.link}>{t('Places.menuPriceLabel', { price: price.price })}</a>}
          </div> : location}
        </div>
        {!!meals.length && <section id="meals" className={styles.meals} aria-label={t('Places.mealsAt', { name })}>
          <ul className={styles.rail}>{meals.map((meal, i) => {
            const label = isCleanCaption(meal.caption) ? meal.caption : t('Places.mealAlt', { name })
            return <li key={meal.id}><Link href={path('/meal/' + meal.id)} prefetch={false}>
              <Image src={mealPhotoUrl(meal.id, 720)} width={720} height={720} unoptimized
                alt="" loading={i === 0 ? 'eager' : 'lazy'} />
              <span>{label}</span>
            </Link></li>
          })}</ul>
        </section>}
      </div>
      <section className={styles.section}>
        {order ? location : vacant ? <>
          <h2>{locale === 'en' ? 'Is this your regular spot?' : t('Places.maitredEmptyHead', { name })}</h2>
          <p>{locale === 'en' ? 'Someone’s going here for the first time tonight. What would you tell them to order?' :
            t('Places.maitredEmptyBody', { name })}</p>
          <Link className={styles.link} href={path('/maitre-d')}>{t('Places.maitredHow')}</Link>
        </> : <p>{state.status === 'held' ? t('Places.maitredNoNote') :
          state.status === 'disabled' ? t('Places.maitredDisabled') :
          state.status === 'unresolved' ? t('Places.maitredUnresolved') : t('MaitredPage.proofUnavailable')}</p>}
        {review && <a href={'/blog/' + review.slug} hrefLang="en" className={styles.row}>
          {t('Places.fullReview')}
        </a>}
      </section>
      <section className={styles.section}>
        <h2>{vacant && locale === 'en' ? 'Everyone’s a regular somewhere. Maybe this is your somewhere.' : t('Places.dinerTitle')}</h2>
        <a href={path('/app')} className={styles.action}>{t('Places.postMeal')}</a>
        <nav className={styles.links} aria-label={t('Nav.restaurants')}>
          {!place.claimed && <Link href={path('/claim/' + slug)} prefetch={false}>{t('Places.claimCta')}</Link>}
          <Link href={path('/partner')}>{t('Places.ownerCta')}</Link>
          <Link href={path('/standings')}>{t('Places.standings')}</Link>
        </nav>
        <DiscoverySearch locale={locale} />
      </section>
    </div>
  </main>
}
