/* eslint-disable @next/next/no-img-element -- plain <img>: the plate is already sized WebP (images are
   unoptimised site-wide). */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl } from '@/lib/store-campaign'
import { PLATES, plateVariant } from '@/components/agr/plates'
import styles from './SimpleHome.module.css'

/**
 * The home page, Direction A "Answer first" (Devon, 14 Dec 2026: "A, answer first (Rec.)"; boards in
 * side-session-notes/…/website-simplify-20261214). A tester could not tell what Makan is from the old
 * 24-screen page, so the first screen now says it: the headline, what Makan is, the store buttons and
 * the "What to order here" card. Then three steps and one line for restaurants.
 *
 * Devon, 14 Dec 2026 ("so we can simplify the website further"): every block must answer what Makan is, who
 * it is for or what to do next. The saved-meals grid, the closing download block (its store buttons repeated
 * the hero's) and the restaurant block's two facts and photo are cut. #get now sits on the hero's store buttons.
 *
 * Every word is from the `Agr` and `Nav` messages; `Agr.home.*` are the lines Devon approved for this page.
 * Server-rendered only: no client runtime, no 3D, no data reads.
 */

const USUAL = PLATES[0]        // Harissa prawns, Kendal Street Kitchen: the site's existing example card

const Crown = () => (
  <svg className={styles.crown} viewBox="0 0 35 27" width="24" height="18" aria-hidden="true">
    <path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

export default async function SimpleHome({ locale }: { locale: string }) {
  const [t, nav] = await Promise.all([
    getTranslations({ locale, namespace: 'Agr' }),
    getTranslations({ locale, namespace: 'Nav' }),
  ])
  const b = (chunks: React.ReactNode) => <b>{chunks}</b>

  return (
    <main id="main-content" className={styles.home}>
      {/* /app sends anyone it cannot route to a store to #get (app/[locale]/app/route.ts): keep the id. */}
      <section id="get" className={`${styles.hero} ${styles.wrap}`}>
        <div>
          <h1 className={styles.title}>{t('hero.title')}</h1>
          <p className={styles.sub}>{t('home.sub')}</p>
          <div className={styles.stores}>
            <a href={APP_STORE_URL} data-surface="hero" target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={t('end.appStore')} width={156} height={52} /></a>
            <a href={playStoreUrl('hero')} data-surface="hero" target="_blank" rel="noopener"><img src="/mockup-assets/google-play-badge.png" alt={t('end.googlePlay')} width={134} height={52} /></a>
          </div>
          {/* Desktop only: a phone visitor is already on the phone. */}
          <Link className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('end.qrLabel')}>
            <img src="/app-download-qr.svg" alt="" width={96} height={96} loading="lazy" />
            <span>{t('end.qrScan')}</span>
          </Link>
        </div>
        {/* An illustration of the answer card, so it stays out of search snippets and AI answers. */}
        <figure className={styles.card} data-nosnippet="">
          <img className={styles.cardPhoto} src={USUAL.src} srcSet={`${plateVariant(USUAL.src, 384)} 384w, ${USUAL.src} 768w`} sizes="(max-width: 820px) 112px, 440px" alt={t('c4.alt', { dish: USUAL.name, venue: USUAL.venue })} width={768} height={768} loading="eager" fetchPriority="high" decoding="async" />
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

      <section id="for-restaurants" className={styles.rest} aria-labelledby="home-rest">
        <div className={`${styles.restIn} ${styles.wrap}`}>
          <div>
            <span className={styles.capInk}>{t('c7.cap')}</span>
            <h2 id="home-rest" className={styles.h2}>{t('c7.title')}</h2>
          </div>
          <Link className={styles.btn} href={localizePath(locale, '/partner')}>{t('c7.cta')}</Link>
        </div>
      </section>
    </main>
  )
}
