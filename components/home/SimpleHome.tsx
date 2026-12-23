/* eslint-disable @next/next/no-img-element -- plain <img>: the plates are already sized WebP and the meal
   photos are /api/photo resizes (images are unoptimised site-wide). */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { appStoreUrl, playStoreUrl, type StoreSurface } from '@/lib/store-campaign'
import { mealPhotoUrl } from '@/lib/photo'
import type { WallMeal } from '@/lib/dish-wall'
import { getPlaceIndex } from '@/lib/place-directory'
import { still } from '@/lib/clips'
import { homeMeals } from '@/lib/home-meals'
import { plateVariant } from '@/components/agr/plates'
import ShowClip from '@/components/site/ShowClip'
import AppTrio from './AppTrio'
import HeroScene from './HeroScene'
import { NATIVE_MAITRED_COPY } from '@/components/maitred/native-copy'
import { AnswerCard, RegularsClimb } from './MaitredCards'
import styles from './SimpleHome.module.css'
import { emphNode, emphText, pick, type Picks } from '@/lib/emphasis'
import ProofCount from './ProofCount'
import { getMealCount, getPlaceStats } from '@/lib/makan-stats'
import { FALLBACK_PLACE_STATS } from '@/lib/aggregates/types'

// Devon, 16 Dec 2026: the words a 20-persona read found carry each beat (attention-20261216/PERSONA-EMPHASIS.md).
// big: false is body emphasis (deep orange); the rest are headline words in Makan Orange.
const PICKS: Picks = {
  'hero.title': { en: 'worth ordering', id: 'layak dipesan' },
  'home.sub': { en: 'top regular', id: 'pelanggan tetap teratas', big: false },
  'home.step2': { en: 'Come back', id: 'Datang lagi', big: false },
  'home.step3': { en: 'Maître d’ title', id: 'gelar Maître d’', big: false },
  'c7.title': { en: 'your regulars', id: 'pelanggan tetapmu' },
  'c7.fact': { en: 'can’t be bought', id: 'Tidak bisa dibeli', big: false },
  'end.stayOpen': { en: 'stay open', id: 'tetap buka' },
  'end.goBack': { en: 'Go back', id: 'Balik lagi' },
}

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
 * Devon, 15 Dec 2026 ("lets build on whats live today, bring the hero over, keep the how it works bit we just made, keep
 * everything else from whats live now"; then "port the live hero … i like how it goes from the map to open the venue
 * to see the maitre d rec"; board in analysis/website-positioning-20261215/answer-first-board): the hero keeps the
 * live map-to-restaurant clip. How it works keeps its layout but shows one dish all the way through (harissa
 * prawns at Kendal Street Kitchen, the place the hero opens): the composer still, the Regulars table where You
 * climbs to first and takes the crown, then the card with You as Maître d'. Those two cards are live HTML so the crown can
 * bounce (MaitredCards.tsx).
 *
 * Every word is from the `Agr`, `Nav` and `Redesign` messages and the app's own Maître d' copy (native-copy.ts); `Agr.home.*` are the lines Devon approved for this
 * page (app1-3 are the published store-listing headlines). The one data read is the daily-cached dish wall the
 * old home already used; the curated plates fill in when it is empty or unreachable.
 */

/** The one dish the hero and How it works follow: a real saved meal (Makan Studio Meals.tsv, photo 3mFSCNvcHvd3aHIDoY5M). */
const DISH = 'Harissa prawns'
const AV = { maya: '/home/av-maya.webp', noah: '/home/av-noah.webp', you: '/home/av-you.webp' }

type FeedMeal = { key: string; dish: string; venue: string; src: string; srcSet: string; href?: string }

/**
 * Eight real saved meals: the live wall first, the curated plates when the wall is short or unreachable. Each links
 * to its restaurant's page when the place index knows the venue (Devon, 15 Dec 2026: "allow clicking on the meals
 * people saved").
 */
function feedMeals(wall: WallMeal[], slugs: Map<string, string>, locale: string): FeedMeal[] {
  return homeMeals(wall).map(({ id, dish, venue, plate }) => {
    const slug = slugs.get(venue.trim().toLowerCase())
    const src = plate ?? mealPhotoUrl(id, 480)
    const srcSet = plate
      ? `${plateVariant(plate, 384)} 384w, ${plate} 768w`
      : `${mealPhotoUrl(id, 240)} 240w, ${src} 480w, ${mealPhotoUrl(id, 720)} 720w`
    return { key: id, dish, venue, src, srcSet, href: slug ? localizePath(locale, `/places/${slug}`) : undefined }
  })
}

// Devon, 16 Dec 2026: the middle phone zooms out on the map to show how widely Makan is available (AppTrio.tsx).
const APPS = [
  { title: 'home.app1Title', sub: 'home.app1Sub', clip: '01-Feed' },
  { title: 'home.app2Title', sub: 'home.app2Sub', clip: '14-World-map' },
  { title: 'home.app3Title', sub: 'home.app3Sub', clip: '07-Eat-or-Yeet' },
] as const

export default async function SimpleHome({ locale, wall }: { locale: string; wall: WallMeal[] }) {
  const [t, nav, site, visit] = await Promise.all([
    getTranslations({ locale, namespace: 'Agr' }),
    getTranslations({ locale, namespace: 'Nav' }),
    getTranslations({ locale, namespace: 'Redesign' }),
    getTranslations({ locale, namespace: 'Places' }),
  ])
  const b = (chunks: React.ReactNode) => <b>{chunks}</b>
  const em = (key: string) => emphText(t(key), ...pick(PICKS, key, locale))
  const emNode = (key: string, node: React.ReactNode) => emphNode(node, ...pick(PICKS, key, locale))
  const app = NATIVE_MAITRED_COPY[locale === 'id' ? 'id' : 'en']
  // The place index is the hourly-cached read the /places pages already share; a failure only drops the links.
  const [index, mealCount, placeStats] = await Promise.all([getPlaceIndex().catch(() => []), getMealCount(), getPlaceStats()])
  // Traction (Devon, 16 Dec 2026). Meals: the live count, rounded down to the hundred as the old hero counter was.
  // Restaurants: venues with at least one meal saved, from the hourly aggregate, rounded down to the ten. Each one
  // hides when it cannot be read; the hand-set fallback floor is never shown as a count.
  const proofMeals = mealCount !== null && mealCount >= 100 ? Math.floor(mealCount / 100) * 100 : null
  const venues = placeStats === FALLBACK_PLACE_STATS ? 0 : placeStats.places
  const proofVenues = venues >= 100 ? Math.floor(venues / 10) * 10 : venues > 0 ? venues : null
  const slugs = new Map(index.map((p) => [p.name.trim().toLowerCase(), p.slug] as const))
  const meals = feedMeals(wall, slugs, locale)
  // Both badges show their body at the same height (Devon, 15 Dec 2026: "why is google play badge smaller"). The Play
  // badge file is cropped to its body (564 x 168): Google's PNG carried 41px of clear space inside it, which made the
  // visible badge a third shorter. The gap between the badges is the clear space now.
  const stores = (surface: StoreSurface) => (
    <div className={styles.stores}>
      <a href={appStoreUrl(surface)} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={t('end.appStore')} width={156} height={52} /></a>
      <a href={playStoreUrl(surface)} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/google-play-badge.png" alt={t('end.googlePlay')} width={175} height={52} /></a>
    </div>
  )

  return (
    <main id="main-content" className={styles.home}>
      {/* /app sends anyone it cannot route to a store to #get (app/[locale]/app/route.ts): keep the id. */}
      <section id="get" className={`${styles.hero} ${styles.wrap}`}>
        {/* Desktop: the headline runs the full width over both columns (Devon, 16 Dec 2026: "it can sit above the phone"). */}
        <h1 className={styles.title}>{em('hero.title')}</h1>
        <div className={styles.heroText}>
          <p className={styles.sub}>{em('home.sub')}</p>
          {stores('hero')}
          {/* Desktop only: a phone visitor is already on the phone. */}
          <Link className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('end.qrLabel')}>
            <img src="/app-download-qr.svg" alt="" width={92} height={92} loading="lazy" />
            <span>{t('end.qrScan')}</span>
          </Link>
        </div>
        <div className={styles.heroSide}>
          {/* The phone, and the Maître d' pick lifted out of it (Devon, 16 Dec 2026: "the maitre d rec ... is the most
              important part of the hero"). The card is the app's own, 1:1 (MaitredCards), and stays on screen while the
              phone shows it. Nobody holds KSK's title, so the pick is credited to Devon's visit there (lib/reviews, 15 Jun 2026),
              with no crown (Devon, 23 Dec 2026: "Correct it"). The Bahasa page keeps the old line until Devon approves its
              wording; its phone layers and clip say the same. */}
          <div className={styles.heroStage} data-stage>
            <div className={`${styles.phone} ${styles.heroPhone}`} data-hx-ignore>
              <div className={styles.scr}><span className={styles.island} aria-hidden="true" /><HeroScene locale={locale} /></div>
            </div>
            <AnswerCard className={styles.lift} label={t('c3b.whatToOrder')} dish={DISH} {...(locale === 'id' ? { name: 'Devon Makepeace', role: t('c3b.maitred') } : { name: visit('firsthandVisit', { author: 'Devon Makepeace' }) })} avatar="/press/devon-avatar-160.webp" />
          </div>
        </div>
      </section>

      {/* Traction (Devon, 16 Dec 2026: "make the data its own section after the hero that occupies the whole width"). */}
      {proofMeals !== null || proofVenues !== null ? (
        <section className={styles.traction}>
          <div className={`${styles.wrap} ${styles.tractionRow}`}>
            {proofMeals !== null ? <p><b><ProofCount value={proofMeals} locale={locale} plus /></b><span>{site('meallabel')}</span></p> : null}
            {proofVenues !== null ? <p><b><ProofCount value={proofVenues} locale={locale} plus={venues >= 100} /></b><span>{t('home.proofPlaces')}</span></p> : null}
          </div>
        </section>
      ) : null}

      {/* /maitre-d redirects to /#c3b (next.config.ts), and the header's Maître d’ link scrolls here. */}
      <section id="how-it-works" className={styles.band} aria-labelledby="c3b">
        <div className={`${styles.wrap} ${styles.how}`}>
          <h2 id="c3b" className={styles.h2}>{nav('howItWorks')}</h2>
          <ol className={styles.steps}>
            <li className={styles.s1}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">1</span><p>{t.rich('c3b.step1', { b })}</p></div>
              <div className={`${styles.tile} ${styles.composer}`}>
                {/* Devon, 16 Dec 2026: "the composer needs to be animated being filled in and picture added", then "i dont
                    like how it shows the whole phone height": the top 680 pt of the screen (photo, place, caption). No
                    phone frame: its Dynamic Island would sit on the composer's title bar. */}
                <ShowClip locale={locale} name="26-Post-meal" />
              </div>
            </li>
            <li className={styles.s2}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">2</span><p>{emNode('home.step2', t.rich('home.step2', { b }))}</p></div>
              <RegularsClimb label={t('c3b.regulars')} days={t.raw('runtime.days') as string} people={[
                { id: 'noah', name: 'Noah', avatar: AV.noah },
                { id: 'maya', name: t('c3b.rival3'), avatar: AV.maya },
                { id: 'you', name: t('c3b.you'), avatar: AV.you, you: true },
              ]} />
            </li>
            <li className={styles.s3}>
              <div className={styles.stepcap}><span className={styles.n} aria-hidden="true">3</span><p>{emNode('home.step3', t.rich('home.step3', { b }))}</p></div>
              <AnswerCard label={t('c3b.whatToOrder')} dish={DISH} name={t('c3b.you')} role={t('c3b.maitred')} avatar={AV.you} edit={app.editMenu} />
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
              {(() => {
                const body = <>
                  <img src={m.src} srcSet={m.srcSet} sizes="(max-width: 820px) calc(50vw - 27px), 280px" alt="" width={480} height={480} loading="lazy" decoding="async" />
                  <p>{m.dish}<small>{m.venue}</small></p>
                </>
                return m.href ? <Link className={styles.meal} href={m.href}>{body}</Link> : body
              })()}
            </li>
          ))}
        </ul>
        <Link className={styles.more} href={localizePath(locale, '/places')}>{site('places')}</Link>
      </section>

      <section id="features" className={`${styles.section} ${styles.wrap} ${styles.features}`}>
        <AppTrio locale={locale} items={APPS.map((a) => ({ ...a, title: t(a.title), sub: t(a.sub) }))} />
      </section>

      <section id="for-restaurants" className={styles.band} aria-labelledby="home-rest">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div className={styles.facts}>
            <span className={styles.capInk}>{t('c7.cap')}</span>
            <h2 id="home-rest" className={`${styles.h2} ${styles.afterCap}`}>{em('c7.title')}</h2>
            <p className={styles.body}>{t.rich('c7.body', { b: (chunks) => chunks })}</p>
            <p>{em('c7.fact')}</p>
            <p>{t('c7.staff')}</p>
            <p>{t('c7.offer')}</p>
            <Link className={styles.btn} href={localizePath(locale, '/partner')}>{t('c7.cta')}</Link>
          </div>
          <div className={`${styles.tile} ${styles.flush} ${styles.restClip}`}><img {...still(locale, '21-Card')} alt="" loading="lazy" decoding="async" /></div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.end} ${styles.wrap}`} aria-labelledby="home-end">
        {/* Devon, 16 Dec 2026 ("add a sense of urgency"): why going back matters, said to diners. */}
        <span className={styles.cap}>{t('end.label')}</span>
        <p className={`${styles.h3} ${styles.stayOpen}`}>{em('end.stayOpen')}</p>
        {/* Devon, 16 Dec 2026 ("Go back to places"): the title says what the line above it asks, instead of pulling toward
            somewhere new (persona read v2). end.title stays for the 3D home on /dev-preview. */}
        <h2 id="home-end" className={`${styles.h2} ${styles.afterCap}`}>{em('end.goBack')}</h2>
        <p className={styles.sub}>{t('end.sub')}</p>
        {stores('home-end')}
        {/* Computers: the same QR as the hero, for readers who decide at the bottom (home page persona audit, Devon's
            picks, 16 Dec 2026). Hidden on phones with the hero's. */}
        <Link className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('end.qrLabel')}>
          <img src="/app-download-qr.svg" alt="" width={92} height={92} loading="lazy" />
          <span>{t('end.qrScan')}</span>
        </Link>
      </section>
    </main>
  )
}
