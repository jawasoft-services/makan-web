/* eslint-disable @next/next/no-img-element -- plain <img>: the plates are already sized WebP and the meal
   photos are /api/photo resizes (images are unoptimised site-wide). */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'
import { mealPhotoUrl } from '@/lib/photo'
import type { WallMeal } from '@/lib/dish-wall'
import { HOME_CLIP_PHOTOS, still, type ClipName } from '@/lib/clips'
import { PLATES, plateVariant } from '@/components/agr/plates'
import ShowClip from '@/components/site/ShowClip'
import styles from './SimpleHome.module.css'

/**
 * The home page, Direction A "Answer first" (Devon, 14 Dec 2026: "A, answer first (Rec.)"; boards in
 * side-session-notes/…/website-simplify-20261214).
 *
 * Devon, 14 Dec 2026 (show-not-tell boards, show/home.html, words in WORDS-show-20261214.md): the page shows the
 * app instead of describing it. Order: the hero with the map-to-restaurant clip, How it works (composer tall on the left,
 * the regulars table and the usual card stacked on the right, each caption above its clip), eight real saved meals,
 * the three store-listing headlines over the feed, top meals and Eat or Yeet clips, the restaurant block with its facts
 * and the Maître d' card, and the closing download block. #get stays on the hero's store buttons.
 *
 * Devon, 14 Dec 2026 ("show a mock maitre d table here, animating visits increasing"): step 2 shows the regulars
 * table with the visits going up and the ranks changing. The table shows once on the page, so the restaurant block
 * keeps only the Maître d' card, as a still.
 *
 * Every word is from the `Agr`, `Nav` and `Redesign` messages; `Agr.home.*` are the lines Devon approved for this
 * page (app1-3 are the published store-listing headlines). The one data read is the daily-cached dish wall the
 * old home already used; the curated plates fill in when it is empty or unreachable.
 */

const MEALS = 8

type FeedMeal = { key: string; dish: string; venue: string; src: string; srcSet: string }

/** Eight real saved meals: the live wall first, the curated plates when the wall is short or unreachable. */
function feedMeals(wall: WallMeal[]): FeedMeal[] {
  // A photo that already plays inside one of the page's clips is skipped (each meal photo once per page).
  const live = wall
    .filter((m) => m.dish && m.venue && !HOME_CLIP_PHOTOS.has(m.id))
    .map((m) => ({ key: m.id, dish: m.dish, venue: m.venue, src: mealPhotoUrl(m.id, 480), srcSet: `${mealPhotoUrl(m.id, 240)} 240w, ${mealPhotoUrl(m.id, 480)} 480w, ${mealPhotoUrl(m.id, 720)} 720w` }))
  const plates = PLATES.map((p) => ({ key: p.src, dish: p.name, venue: p.venue, src: p.src, srcSet: `${plateVariant(p.src, 384)} 384w, ${p.src} 768w` }))
  const seen = new Set<string>()
  return [...live, ...plates].filter((m) => {
    const k = `${m.dish}|${m.venue}`.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, MEALS)
}

/** An iPhone frame cut off at the bottom, the clip flush with the top of the screen under the Dynamic Island. */
function Phone({ locale, name, show, className, eager }: { locale: string; name: ClipName; show: number; className?: string; eager?: boolean }) {
  return (
    <div className={`${styles.phone} ${className ?? ''}`} style={{ ['--show' as string]: show }}>
      <div className={styles.scr}><span className={styles.island} aria-hidden="true" /><ShowClip locale={locale} name={name} eager={eager} /></div>
    </div>
  )
}

const APPS = [
  { title: 'home.app1Title', sub: 'home.app1Sub', clip: '01-Scroll-and-Crave' },
  // The Discover map plays in the hero, so this card shows dishes (Devon, 14 Dec 2026: "Swap feature clip").
  { title: 'home.app2Title', sub: 'home.app2Sub', clip: '43-Top-meals' },
  { title: 'home.app3Title', sub: 'home.app3Sub', clip: '07-Top-pick' },
] as const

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
      {/* /app sends anyone it cannot route to a store to #get (app/[locale]/app/route.ts): keep the id. */}
      <section id="get" className={`${styles.hero} ${styles.wrap}`}>
        <div className={styles.heroText}>
          <h1 className={styles.title}>{t('hero.title')}</h1>
          <p className={styles.sub}>{t('home.sub')}</p>
          {stores('hero')}
          {/* Desktop only: a phone visitor is already on the phone. */}
          <Link className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('end.qrLabel')}>
            <img src="/app-download-qr.svg" alt="" width={92} height={92} loading="lazy" />
            <span>{t('end.qrScan')}</span>
          </Link>
        </div>
        <Phone locale={locale} name="17-Open-restaurant" show={660} className={styles.heroPhone} eager />
      </section>

      {/* /maitre-d redirects to /#c3b (next.config.ts), and the header's Maître d’ link scrolls here. */}
      <section id="how-it-works" className={styles.band} aria-labelledby="c3b">
        <div className={`${styles.wrap} ${styles.how}`}>
          <h2 id="c3b" className={styles.h2}>{nav('howItWorks')}</h2>
          <ol className={styles.steps}>
            <li className={styles.s1}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">1</span><p>{t.rich('c3b.step1', { b })}</p></div>
              <div className={`${styles.tile} ${styles.composer}`}><ShowClip locale={locale} name="26-Composer" /></div>
            </li>
            <li className={styles.s2}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">2</span><p>{t.rich('home.step2', { b })}</p></div>
              <div className={`${styles.tile} ${styles.flush}`}><ShowClip locale={locale} name="04-Regulars-climb" /></div>
            </li>
            <li className={styles.s3}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">3</span><p>{t.rich('home.step3', { b })}</p></div>
              <div className={`${styles.tile} ${styles.flush}`}><ShowClip locale={locale} name="05-Usual-card" /></div>
            </li>
          </ol>
        </div>
      </section>

      <section id="proof" className={`${styles.section} ${styles.wrap}`} aria-labelledby="home-feed">
        <span className={styles.cap}>{t('c4.feedLabel')}</span>
        <h2 id="home-feed" className={`${styles.h2} ${styles.afterCap}`}>{t('c4.head1')} {t('c4.head2')}</h2>
        <ul className={styles.meals}>
          {meals.map((m) => (
            <li key={m.key}>
              <img src={m.src} srcSet={m.srcSet} sizes="(max-width: 820px) calc(50vw - 27px), 280px" alt="" width={480} height={480} loading="lazy" decoding="async" />
              <p>{m.dish}<small>{m.venue}</small></p>
            </li>
          ))}
        </ul>
        <Link className={styles.more} href={localizePath(locale, '/places')}>{site('places')} →</Link>
      </section>

      <section id="features" className={`${styles.section} ${styles.wrap}`}>
        <ul className={styles.trio}>
          {APPS.map((a) => (
            <li key={a.clip}>
              <h3 className={styles.h3}>{t(a.title)}</h3>
              <p>{t(a.sub)}</p>
              <Phone locale={locale} name={a.clip} show={640} className={styles.trioPhone} />
            </li>
          ))}
        </ul>
      </section>

      <section id="for-restaurants" className={styles.band} aria-labelledby="home-rest">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div className={styles.facts}>
            <span className={styles.capInk}>{t('c7.cap')}</span>
            <h2 id="home-rest" className={`${styles.h2} ${styles.afterCap}`}>{t('c7.title')}</h2>
            <p className={styles.body}>{t.rich('c7.body', { b })}</p>
            <p>{t('c7.fact')}</p>
            <p>{t('c7.offer')}</p>
            <Link className={styles.btn} href={localizePath(locale, '/partner')}>{t('c7.cta')}</Link>
          </div>
          <div className={`${styles.tile} ${styles.flush} ${styles.restClip}`}><img {...still(locale, '21-Card')} alt="" loading="lazy" decoding="async" /></div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.end} ${styles.wrap}`} aria-labelledby="home-end">
        <span className={styles.cap}>{t('end.label')}</span>
        <h2 id="home-end" className={`${styles.h2} ${styles.afterCap}`}>{t('end.title')}</h2>
        <p className={styles.sub}>{t('end.sub')}</p>
        {stores('home-end')}
      </section>
    </main>
  )
}
