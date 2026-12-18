/* eslint-disable @next/next/no-img-element -- use the official store artwork at its intrinsic ratio */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'
import DiscoverySearch from '@/components/places/DiscoverySearch'
import { previewPath } from '@/i18n/preview-paths'
import OrderDemo from './OrderDemo'
import CameraRoll from './CameraRoll'
import FriendsPhone from './FriendsPhone'
import styles from './RegularHome.module.css'

// For local review. Keep draft wording out of the live message bundles.
const copy = {
  en: {
    headline: ['Everyone’s', <>a <em>regular</em></>, 'somewhere.'],
    camera: <>Your <em>camera roll</em> is full of food.</>,
    regular: <>Think you know your <em>favourite</em> restaurant best?</>,
    closing: <>Your favourite restaurant is somebody else’s <em>first visit</em>.</>,
  },
  id: {
    headline: ['Setiap orang', 'punya tempat', <><em>langganan</em>.</>],
    camera: <><em>Galeri fotomu</em> penuh foto makanan.</>,
    regular: <>Seberapa kenal kamu dengan restoran <em>favoritmu</em>?</>,
    closing: <>Restoran favoritmu mungkin baru <em>pertama kali</em> dikunjungi orang lain.</>,
  },
}

export default async function RegularHome({ locale }: { locale: string }) {
  const t = await getTranslations({ locale })
  const words = locale === 'id' ? copy.id : copy.en
  const passageLink = (href: string, title: string) => (
    <Link prefetch={false} className={styles.link} href={previewPath(locale, href)}>{title}</Link>
  )
  const b = (chunks: React.ReactNode) => <b>{chunks}</b>
  // Orange on the word that carries the heading, from the approved message itself.
  const accent = (text: string, word: string) => {
    const i = text.toLowerCase().indexOf(word.toLowerCase())
    return i < 0 ? text : <>{text.slice(0, i)}<em>{text.slice(i, i + word.length)}</em>{text.slice(i + word.length)}</>
  }
  const stores = (surface: StoreSurface) => (
    <div className={styles.stores}>
      <a href={APP_STORE_URL} data-surface={surface} target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={t('Agr.end.appStore')} width={144} height={48} /></a>
      <a href={playStoreUrl(surface)} data-surface={surface} target="_blank" rel="noopener"><img src="/mockup-assets/google-play-badge.png" alt={t('Agr.end.googlePlay')} width={186} height={72} /></a>
    </div>
  )

  return (
    <main id="main-content" className={styles.home}>
      <div className={styles.wrap}>
        <section className={styles.journey} data-journey="">
          <div className={styles.hero}>
            <div className={styles.opening}>
              <h1>{words.headline.map((line, i) => <span key={i}>{i ? ' ' : ''}{line}</span>)}</h1>
              {locale === 'en' && <p className={styles.friend}>You know when a friend says, “Get this. It’s what I always order”?</p>}
              <p className={styles.lead}>{t('Agr.home.sub')}</p>
              <div id="proof" className={styles.discovery}>
                <div id="home-feed"><DiscoverySearch locale={locale} /></div>
              </div>
              <div className={styles.download} id="get">
                {stores('hero')}
                <a className={styles.qr} href={localizePath(locale, '/app')} aria-label={t('Agr.end.qrLabel')}>
                  <img src="/app-download-qr.svg" alt="" width="80" height="80" loading="lazy" /><span>{t('Agr.end.qrScan')}</span>
                </a>
              </div>
            </div>
            <OrderDemo locale={locale} />
          </div>
        </section>

        <div className={styles.afterDemo}>{passageLink('/places', t('Redesign.places'))}</div>
        <section id="how-it-works" className={styles.roll}>
          <div>
            <h2>{words.camera}</h2>
            <p>{t.rich('Agr.c3b.step1', { b })}</p>
            <p>{t('Redesign.body.1')}</p>
            {passageLink('/how-it-works', t('Nav.howItWorks'))}
          </div>
          <CameraRoll locale={locale} />
        </section>
        <section id="friends" className={styles.roll + ' ' + styles.flip}>
          <div>
            <h2>{accent(t('Home.Showcase.friendsTitle'), locale === 'id' ? 'teman' : 'Friends')}</h2>
            <p>{t('Home.How.step2Body')}</p>
          </div>
          <FriendsPhone locale={locale} />
        </section>
        <section id="c3b" data-passage="" className={styles.row}>
          <h2>{words.regular}</h2>
          <div id="features">
            <p>{t.rich('Agr.home.step2', { b })}</p>
            <p>{t.rich('Agr.home.step3', { b })}</p>
            <div className={styles.links}>
              {passageLink('/maitre-d', t('Agr.c3b.maitred'))}
              {passageLink('/standings', t('Nav.standings'))}
            </div>
          </div>
        </section>
        <section id="for-restaurants" data-passage="" className={styles.row}>
          <h2 id="home-rest">{t('Agr.c7.title')}</h2>
          <div>
            <p>{t('Redesign.restaurantbody')}</p>
            {passageLink('/partner', t('Agr.c7.cta'))}
          </div>
        </section>
        <section data-passage="" className={styles.end}>
          <h2 id="home-end">{words.closing}</h2>
          {stores('home-end')}
        </section>
      </div>
    </main>
  )
}
