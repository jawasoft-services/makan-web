/* eslint-disable @next/next/no-img-element -- site photos and store badges are plain images, as on the home page */
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { localizePath } from '@/i18n/paths'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl } from '@/lib/store-campaign'
import { getMaitredDirectory, type MaitredVenue } from '@/lib/maitred'
import { SITE_URL } from '@/lib/site-metadata'
import { safeJsonLd } from '@/lib/safe-json-ld'
import { localPhoto } from '@/lib/local-photo'
import home from './SimpleHome.module.css'
import styles from './SimpleMaitred.module.css'
import { emphText } from '@/lib/emphasis'
import { AnswerCard } from './MaitredCards'

// Devon, 16 Dec 2026: words a 20-persona read found carry each beat (attention-20261216/PERSONA-EMPHASIS.md).
const PICK = {
  title: { en: 'the regular', id: 'para pelanggan tetap' },
  body: { en: 'top regular', id: 'pelanggan tetap teratas' },
  earning: { en: 'earned', id: 'diraih' },
  comeBack: { en: 'Come back', id: 'Kembali' },
}

/**
 * The Maître d’ page (Devon, 16 Dec 2026: "maitre d … should open on new screens, with maitre d explaining the feature
 * and showing all the maitre d's picks at all restaurants"). Every word is existing approved copy (messages
 * Decision.Maitred and MaitredPage, EN and ID). The picks come first: every restaurant with a current, public
 * Maître d’ and a published pick (lib/maitred.ts, the same list the place pages use). A restaurant whose Maître d’ has
 * not chosen a dish yet is listed under it. How the title is earned and the questions follow; the store badges close.
 *
 * The photo is the newest public meal at the restaurant (lib/aggregates/maitred.ts), as on the earlier approved pick
 * cards. Type is as large as each line can be at its width (eye predictor, attention board 16 Dec 2026).
 */
export default async function SimpleMaitred({ locale }: { locale: string }) {
  const t = await getTranslations('Decision.Maitred')
  const page = await getTranslations('MaitredPage')
  const end = await getTranslations('Agr')
  const places = await getTranslations('Places')
  const directory = await getMaitredDirectory()
  const lang = locale === 'id' ? 'id' : 'en'
  const picks = directory.venues.filter((v) => v.notes.always)
  const others = directory.venues.filter((v) => !v.notes.always)
  const steps = page.raw('demo.steps') as { id: string; title: string; body: string }[]
  const faqs = (page.raw('faqs') as { question: string; answer: string }[]).slice(0, 3)
  const published = picks.filter(v => v.notes.always.trim())
  const url = SITE_URL + localizePath(locale, '/maitre-d')
  // The first section is a list of published orders, not a ranking or a list of people.
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': url, url, name: t('title'), inLanguage: lang,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    hasPart: faqs.map(({ question, answer }) => ({
      '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
    publisher: { '@id': `${SITE_URL}/#organization` },
    mainEntity: published.length ? {
      '@type': 'ItemList', itemListOrder: 'https://schema.org/ItemListUnordered',
      numberOfItems: published.length,
      itemListElement: published.map((v, i) => {
        const answer = SITE_URL + localizePath(locale, `/places/${v.slug}`) + '#what-to-order'
        const place = v.where ? `${v.name}, ${v.where.city}, ${v.where.country}` : v.name
        return {
          '@type': 'ListItem', position: i + 1, url: answer,
          item: {
            '@type': 'WebPageElement', '@id': answer, url: answer,
            name: places('whatToOrder', { name: v.name }),
            text: places('regularPick', { place, dish: v.notes.always.trim() }),
            about: { '@id': `${SITE_URL}/places/${v.slug}#restaurant` },
          },
        }
      }),
    } : undefined,
  }

  return (
    <main id="main-content" className={`${home.home} ${styles.page}`}>
      <section className={`${home.wrap} ${styles.hero}`}>
        <span className={home.cap}>{t('eyebrow')}</span>
        <h1 className={`${home.title} ${styles.h1}`}>{emphText(t('title'), PICK.title[lang])}</h1>
        <p className={`${home.sub} ${styles.lede}`}>
          {directory.venues.length
            ? emphText(t('body', { count: directory.venues.length }), PICK.body[lang], false)
            : page(directory.status === 'disabled' ? 'proofDisabled' : directory.status === 'unavailable' ? 'proofUnavailable' : 'proofEmpty')}
        </p>
      </section>

      {picks.length ? (
        <section className={`${home.wrap} ${styles.picksWrap}`} aria-label={t('eyebrow')}>
          <ul className={`${styles.picks} ${picks.length === 1 ? styles.one : ''}`}>
            {picks.map((v) => <li key={v.placeId}><Pick venue={v} locale={locale} label={end('c3b.whatToOrder')} role={end('c3b.maitred')} /></li>)}
          </ul>
        </section>
      ) : null}

      {others.length ? (
        <section className={`${home.wrap} ${styles.others}`} aria-labelledby="md-others">
          <h2 id="md-others" className={styles.h3}>{t('othersTitle')}</h2>
          <p className={styles.note}>{t('othersSub')}</p>
          <ul>
            {others.map((v) => (
              <li key={v.placeId}>
                <Link href={localizePath(locale, `/places/${v.slug}`)}>
                  <Avatar venue={v} />
                  <span><b>{v.name}</b><small>{v.where ? `${v.where.city} · ` : ''}{v.holderName}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={home.band} aria-labelledby="md-earn">
        <div className={home.wrap}>
          <h2 id="md-earn" className={`${home.h2} ${styles.h2}`}>{emphText(page('earningTitle'), PICK.earning[lang])}</h2>
          <p className={styles.def}>{page('definition')}</p>
          <ol className={styles.steps}>
            {steps.map((s, i) => (
              <li key={s.id}>
                <span className={home.n} aria-hidden="true">{i + 1}</span>
                <div><h3>{s.id === 'qualify' ? emphText(s.title, PICK.comeBack[lang]) : s.title}</h3><p>{s.body}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${home.section} ${home.wrap} ${styles.faqSec}`} aria-labelledby="md-faq">
        <h2 id="md-faq" className={`${home.h2} ${styles.h2}`}>{page('faqTitle')}</h2>
        <div className={styles.faq}>
          {faqs.map((f, i) => <details key={f.question} name="md-faq" open={i === 0}><summary>{f.question}</summary><p>{f.answer}</p></details>)}
        </div>
      </section>

      <section className={`${home.section} ${home.end} ${home.wrap}`} aria-labelledby="md-end">
        <h2 id="md-end" className={`${home.h2} ${styles.h2}`}>{page('downloadStart')} <span className={styles.em}>{page('downloadEnd')}</span></h2>
        <div className={`${home.stores} ${styles.stores}`}>
          <a href={APP_STORE_URL} data-surface="maitre-d" target="_blank" rel="noopener"><img src="/redesign/app-store.svg" alt={end('end.appStore')} width={156} height={52} /></a>
          <a href={playStoreUrl('maitre-d')} data-surface="maitre-d" target="_blank" rel="noopener"><img src="/redesign/google-play-badge.png" alt={end('end.googlePlay')} width={175} height={52} /></a>
        </div>
        <Link className={styles.partner} href={localizePath(locale, '/partner')}>{page('partnerLink')}</Link>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
    </main>
  )
}

function Avatar({ venue }: { venue: MaitredVenue }) {
  return venue.holderPhoto
    ? <img className={styles.av} src={localPhoto(venue.holderPhoto, 48)} alt="" width={48} height={48} loading="lazy" decoding="async" />
    : <span className={styles.av} aria-hidden="true">{venue.holderName.slice(0, 1).toUpperCase()}</span>
}

function Pick({ venue, locale, label, role }: { venue: MaitredVenue; locale: string; label: string; role: string }) {
  const src = venue.photo ? localPhoto(venue.photo, 480) : null
  return (
    <Link className={styles.pick} href={localizePath(locale, `/places/${venue.slug}`)}>
      {src ? <img src={src} alt="" width={480} height={480} loading="lazy" decoding="async" /> : <span className={styles.noPhoto} aria-hidden="true" />}
      {/* As on the app's place page: the venue, then its "What to order here" card, drawn 1:1 (MaitredCards). */}
      <span className={styles.venue}>{venue.name}{venue.where ? ` · ${venue.where.city}` : ''}</span>
      <span className={styles.answer}><AnswerCard label={label} dish={venue.notes.always} name={venue.holderName} role={role} avatar={venue.holderPhoto ? localPhoto(venue.holderPhoto, 96) : undefined} /></span>
    </Link>
  )
}
