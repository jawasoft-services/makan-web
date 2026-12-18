/* eslint-disable @next/next/no-img-element -- official store badges and QR use their original artwork */
import Link from 'next/link'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { previewPath } from '@/i18n/preview-paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl } from '@/lib/store-campaign'
import { getReview } from '@/lib/reviews'
import NativeIcon from '@/components/home/regular/NativeIcon'
import DiscoverySearch from '@/components/places/DiscoverySearch'
import StaticPicture from '@/components/StaticPicture'
import { chapters, type Episode } from './chapters'
import styles from './Journey.module.css'

type Props = { locale: string; episode?: Episode; download?: boolean }

// All image variants are generated from the existing credited restaurant visits.
// The example and the public directory are separate, even in the fixture build.
function Photo({ dish = 'harissa-prawns', alt, small = false }: {
  dish?: 'harissa-prawns' | 'sea-bass' | 'tiramisu' | 'carbonara-risotto'
  alt: string
  small?: boolean
}) {
  const venue = dish === 'sea-bass' ? 'uli-marylebone' : 'kendal-street-kitchen'
  return <StaticPicture basePath={'/static-images/v1/blog/' + venue + '/' + dish}
    widths={[480, 900, 1400]} width={960} height={960} alt={alt}
    className={styles.food} loading="eager" fetchPriority={small ? 'auto' : 'high'}
    sizes={small ? '(max-width: 820px) 43vw, 240px' : '(max-width: 820px) 90vw, 480px'} />
}

export async function Journey({locale, episode, download}: Props) {
  setRequestLocale(locale)
  const [t, all] = await Promise.all([getTranslations({locale}), chapters(locale)])
  const current = all.find(item => item.key === episode)
  const i = current ? all.indexOf(current) : -1
  const path = (href: string) => previewPath(locale, href)
  const place = t('Agr.ch.venue'), dish = t('Agr.ch.chip1')
  const hub = t('Nav.howItWorks')
  const link = (href: string, label: string) => (
    <Link className={styles.link} href={path(href)} prefetch={false}>{label}</Link>
  )
  const venue = t('Agr.ch.savedMeal')
  const quote = locale === 'id' ? <>Pesan <em>harissa prawns</em>. Rotinya enak buat mencocol sausnya.</> :
    <>Get the <em>harissa prawns</em>. You’ll want the bread for the sauce.</>
  const title = {
    discover: t('Redesign.heads.0'), 'maitre-d': t('Redesign.heads.3'),
    'save-a-meal': t('Home.How.title'), 'shared-tables': t('Home.Showcase.friendsTitle'),
    diary: t('Redesign.heads.1'), 'eat-or-yeet': t('Redesign.heads.2'),
  }
  const heading = episode ? title[episode] : download ? t('Redesign.app') : hub
  const split = heading.lastIndexOf(' ') + 1
  const last = i === all.length - 1
  const person = episode === 'maitre-d' ? 'Maya Patel' : episode === 'shared-tables' ? 'Maya & James' : 'James'
  const comparison = [
    {name: dish, photo: 'harissa-prawns', location: place},
    {name: getReview('uli-marylebone')!.meals[0].caption.split(',')[0], photo: 'sea-bass', location: 'ULI Marylebone'},
  ] as const

  function example() {
    switch (episode) {
      case 'discover': return <>
        <Photo dish="tiramisu" alt={t('Agr.ch.chip2')} />
        <details><summary>{place}<NativeIcon name="chevron-down" /></summary>
          <p>{t('Agr.c3b.whatToOrder')}</p><p><strong>{dish}</strong> · Maya Patel</p>
        </details>
      </>
      case 'maitre-d': return <>
        <Photo alt={venue} />
        <blockquote>“{quote}”</blockquote>
        <p>Maya Patel · {t('Agr.c3b.maitred')}</p>
      </>
      case 'save-a-meal': return <>
        <Photo alt={dish} />
        <details><summary>{t('Agr.ch.save')}<NativeIcon name="chevron-down" /></summary>
          <p>{t('Agr.ch.saved')}</p><p><strong>{venue}</strong></p>
        </details>
      </>
      case 'shared-tables': return <>
        <Photo dish="carbonara-risotto" alt={t('Agr.ch.chip3')} />
        <details><summary>{t('Home.Showcase.friendsLabel')}<NativeIcon name="chevron-down" /></summary>
          <p><strong>Maya & James</strong> · {place}</p><p>{t('Home.Showcase.detailsBody')}</p>
        </details>
      </>
      case 'diary': return <>
        <Photo alt={dish} />
        <details><summary>{t('Agr.ch.viewDiary')}<NativeIcon name="chevron-down" /></summary>
          <p>{t('Home.How.dinner')} · Maya & James</p><p><strong>{venue}</strong></p>
        </details>
      </>
      case 'eat-or-yeet': return <fieldset className={styles.match}>
        <legend>{t('Home.EatOrYeet.tap')}</legend>
        <div>{comparison.map(({name,photo,location}) => <label key={photo}>
          <Photo dish={photo} alt={name} small />
          <span><input type="radio" name="meal" />{name}</span><small>{location}</small>
        </label>)}</div>
      </fieldset>
    }
  }

  return <main id="main-content" data-flow="" className={styles.page}>
    <div className={styles.wrap}>
      <section className={styles.lead}>
        <div>
          {current && <Link className={styles.back} href={path('/how-it-works')}>{hub}</Link>}
          {current && <p className={styles.label}>{current.name}</p>}
          <h1>{heading.slice(0,split)}<em>{heading.slice(split)}</em></h1>
          {current?.story && <p><strong>{current.story}</strong></p>}
          <p>{current?.description ?? t('Agr.home.sub')}</p>
          {episode === 'discover' && <DiscoverySearch locale={locale} />}
          {episode === 'maitre-d' && <details id="how-it-is-earned">
            <summary>{t('MaitredPage.seeHow')}<NativeIcon name="chevron-down" /></summary>
            <p>{t('Redesign.widget.rulesQualify')}</p><p>{t('Redesign.widget.rulesHolder')}</p>
            <p>{t('Redesign.widget.rulesUsual')}</p>
            <p>{locale === 'en' ? 'Earned by coming back. Never bought.' : t('Agr.c7.fact')}</p>
          </details>}
          {episode === 'diary' && link('/places', t('Redesign.places'))}
          {episode === 'eat-or-yeet' && link('/standings', t('Nav.standings'))}
          {episode === 'discover' && link('/places', t('Redesign.places'))}
          {episode === 'maitre-d' && link('/partner', t('Redesign.partner'))}
          {episode && <a className={styles.link} href={path('/app')}>{t('Redesign.app')}</a>}
          {download && <>
            <p>{t('Agr.end.sub')}</p>
            <div className={styles.stores}>
              <a href={APP_STORE_URL} data-surface="app-redirect"><img width={144} height={48} src="/redesign/app-store.svg" alt={t('Agr.end.appStore')} /></a>
              <a href={playStoreUrl('app-redirect')} data-surface="app-redirect"><img width={186} height={72} src="/mockup-assets/google-play-badge.png" alt={t('Agr.end.googlePlay')} /></a>
            </div>
            {link('/how-it-works', hub)}
          </>}
          {!episode && !download && link('/places', t('Redesign.places'))}
        </div>
        {download ? <figure className={styles.qr}>
          <img src="/app-download-qr.svg" width="200" height="200" alt={t('Agr.end.qrLabel')} />
          <figcaption>{t('Agr.end.qrScan')}</figcaption>
        </figure> : current ? <figure className={styles.demo} data-nosnippet="">
          <figcaption>{t('Agr.cr.example')} · {person}{episode === 'maitre-d' ? ' · ' + place : ''}</figcaption>
          {example()}
          <small>@ridorichard</small>
        </figure> : <nav aria-label={t('Nav.features')} className={styles.index}>
          {all.map(item => <Link key={item.key} prefetch={false} href={item.href}>
            <span><strong>{item.name}</strong><span>{item.story ?? item.description}</span></span>
          </Link>)}
        </nav>}
      </section>
      {current && <nav className={styles.pager} aria-label={t('Nav.features')}>
        <Link rel="prev" prefetch={false} href={i === 0 ? path('/how-it-works') : all[i-1].href}>
          {i === 0 ? hub : all[i-1].name}
        </Link>
        <Link rel="next" prefetch={false} href={last ? path('/places') : all[i+1].href}>
          {last ? t('Redesign.places') : all[i+1].name}
        </Link>
      </nav>}
    </div>
  </main>
}
