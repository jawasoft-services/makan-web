/* eslint-disable @next/next/no-img-element -- plain <img>: the plates are already sized WebP and the meal
   photos are /api/photo resizes (images are unoptimised site-wide). */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'
import { mealPhotoUrl } from '@/lib/photo'
import type { WallMeal } from '@/lib/dish-wall'
import { PLATES, plateVariant } from '@/components/agr/plates'
import styles from './SimpleHome.module.css'

/**
 * The home page, Direction A "Answer first" (Devon, 14 Dec 2026: "A, answer first (Rec.)"; boards in
 * side-session-notes/…/website-simplify-20261214). A tester could not tell what Makan is from the old
 * 24-screen page, so the first screen now says it: the headline, what Makan is, the store buttons and
 * the "What to order here" card. Then three steps, real meals, restaurants, and the download (#get).
 *
 * Every word is from the `Agr`, `Nav` and `Redesign` (footer) messages; `Agr.home.*` are the two lines Devon
 * approved for this page. Server-rendered only: no client runtime, no 3D. The one data read is the
 * daily-cached dish wall the old home already used.
 */

const USUAL = PLATES[0]        // Harissa prawns, Kendal Street Kitchen: the site's existing example card
const RESTAURANT = PLATES[6]   // Cannon of lamb, Brasserie Quartier
const FEED = 4

type FeedMeal = { key: string; dish: string; venue: string; src: string; srcSet?: string }

const same = (a: { dish: string; venue: string }, b: { name: string; venue: string }) =>
  a.dish.trim().toLowerCase() === b.name.trim().toLowerCase() && a.venue.trim().toLowerCase() === b.venue.trim().toLowerCase()

/** Four real saved meals: the live wall first, the curated plates when the wall is empty or unreachable. */
function feedMeals(wall: WallMeal[]): FeedMeal[] {
  const shown = [USUAL, RESTAURANT]
  const live = wall
    .filter((m) => m.dish && m.venue && !shown.some((p) => same(m, p)))
    .map((m) => ({ key: m.id, dish: m.dish, venue: m.venue, src: mealPhotoUrl(m.id, 480), srcSet: `${mealPhotoUrl(m.id, 240)} 240w, ${mealPhotoUrl(m.id, 480)} 480w, ${mealPhotoUrl(m.id, 720)} 720w` }))
  const plates = PLATES.filter((p) => !shown.includes(p))
    .map((p) => ({ key: p.src, dish: p.name, venue: p.venue, src: p.src, srcSet: `${plateVariant(p.src, 384)} 384w, ${p.src} 768w` }))
  const seen = new Set<string>()
  return [...live, ...plates].filter((m) => {
    const k = `${m.dish}|${m.venue}`.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, FEED)
}

const Crown = () => (
  <svg className={styles.crown} viewBox="0 0 35 27" width="24" height="18" aria-hidden="true">
    <path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

export default async function SimpleHome({ locale, wall }: { locale: string; wall: WallMeal[] }) {
  const [t, nav, site] = await Promise.all([
    getTranslations({ locale, namespace: 'Agr' }),
    getTranslations({ locale, namespace: 'Nav' }),
    getTranslations({ locale, namespace: 'Redesign' }),
  ])
  const b = (chunks: React.ReactNode) => <b>{chunks}</b>
  const meals = feedMeals(wall)
  const stores = (surface: StoreSurface) => (
    <div className={styles.stores}>
      <a href={APP_STORE_URL} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={t('end.appStore')} width={156} height={52} /></a>
      <a href={playStoreUrl(surface)} data-surface={surface} target="_blank" rel="noopener"><img src="/mockup-assets/google-play-badge.png" alt={t('end.googlePlay')} width={134} height={52} /></a>
    </div>
  )

  return (
    <main id="main-content" className={styles.home}>
      <section className={`${styles.hero} ${styles.wrap}`}>
        <div>
          <h1 className={styles.title}>{t('hero.title')}</h1>
          <p className={styles.sub}>{t('home.sub')}</p>
          {stores('hero')}
        </div>
        {/* An illustration of the answer card, so it stays out of search snippets and AI answers. */}
        <figure className={styles.card} data-nosnippet="">
          <img className={styles.cardPhoto} src={USUAL.src} srcSet={`${plateVariant(USUAL.src, 384)} 384w, ${USUAL.src} 768w`} sizes="(max-width: 820px) calc(100vw - 40px), 440px" alt={t('c4.alt', { dish: USUAL.name, venue: USUAL.venue })} width={768} height={768} loading="eager" fetchPriority="high" decoding="async" />
          <figcaption className={styles.cardBody}>
            <span className={styles.cap}>{t('c7.whatToOrder')}</span>
            <span className={styles.dish}>{USUAL.name}</span>
            <span className={styles.who}><Crown /><span><b>{t('c7.maitred')}</b> · {USUAL.venue}</span></span>
          </figcaption>
        </figure>
      </section>

      {/* /maitre-d redirects to /#c3b (next.config.ts), and the header's Maître d’ link scrolls here. */}
      <section id="how-it-works" className={`${styles.how} ${styles.wrap}`} aria-labelledby="c3b">
        <h2 id="c3b" className={styles.h2}>{nav('howItWorks')}</h2>
        <ol className={styles.steps}>
          {(['c3b.step1', 'home.step2', 'home.step3'] as const).map((key, i) => (
            <li key={key}><span className={styles.n} aria-hidden="true">{i + 1}</span><p>{t.rich(key, { b })}</p></li>
          ))}
        </ol>
      </section>

      <section id="proof" className={`${styles.feed} ${styles.wrap}`} aria-labelledby="home-feed">
        <h2 id="home-feed" className={styles.h2}>{t('c4.feedLabel')}</h2>
        <ul className={styles.grid}>
          {meals.map((m) => (
            <li key={m.key}>
              <img src={m.src} srcSet={m.srcSet} sizes="(max-width: 820px) calc(50vw - 27px), 280px" alt={t('c4.alt', { dish: m.dish, venue: m.venue })} width={480} height={480} loading="lazy" decoding="async" />
              <p>{t('runtime.caption', { name: m.dish, venue: m.venue })}</p>
            </li>
          ))}
        </ul>
        <Link className={styles.more} href={localizePath(locale, '/places')}>{site('places')} →</Link>
      </section>

      <section id="for-restaurants" className={styles.rest} aria-labelledby="home-rest">
        <div className={`${styles.restIn} ${styles.wrap}`}>
          <div>
            <span className={styles.capInk}>{t('c7.cap')}</span>
            <h2 id="home-rest" className={styles.h2}>{t('c7.title')}</h2>
            <p className={styles.fact}>{t('c7.fact')}</p>
            <p className={styles.fact}>{t('c7.offer')}</p>
            <Link className={styles.btn} href={localizePath(locale, '/partner')}>{t('c7.cta')}</Link>
          </div>
          <img className={styles.restPhoto} src={RESTAURANT.src} srcSet={`${plateVariant(RESTAURANT.src, 384)} 384w, ${RESTAURANT.src} 768w`} sizes="(max-width: 820px) calc(100vw - 40px), 520px" alt={t('c4.alt', { dish: RESTAURANT.name, venue: RESTAURANT.venue })} width={768} height={576} loading="lazy" decoding="async" />
        </div>
      </section>

      {/* /app sends anyone it cannot route to a store here (app/[locale]/app/route.ts): keep the id. */}
      <section id="get" className={`${styles.end} ${styles.wrap}`} aria-labelledby="home-get">
        <span className={styles.cap}>{t('end.label')}</span>
        <h2 id="home-get" className={styles.h2}>{t('end.title')}</h2>
        <p className={styles.endSub}>{t('end.sub')}</p>
        {stores('home-end')}
        <Link className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('end.qrLabel')}>
          <img src="/app-download-qr.svg" alt="" width={96} height={96} loading="lazy" />
          <span>{t('end.qrScan')}</span>
        </Link>
      </section>
    </main>
  )
}
