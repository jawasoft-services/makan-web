/* eslint-disable @next/next/no-img-element -- meal photos are app thumbnails or /api/thumb resizes, sized by CSS */
import { getTranslations } from 'next-intl/server'
import Image from 'next/image'
import Link from 'next/link'
import SiteSchema from '@/components/SiteSchema'
import { em } from '@/components/site/text'
import { getEatStandings } from '@/lib/eat-standings'
import { getMaitredDirectory } from '@/lib/maitred'
import { getPlaceDirectory } from '@/lib/place-directory'
import { getAllReviews } from '@/lib/reviews'
import { thumbUrl } from '@/lib/thumb'
import { photoAllowed, wallDish } from '@/lib/dish-wall'
import { localizePath } from '@/i18n/paths'
import PartnerForm from './PartnerForm'
import FindRestaurant from './FindRestaurant'
import { localPhoto } from '@/lib/local-photo'
import './owners.css'

const OLO_REPEAT_GUESTS_SOURCE = 'https://www.olo.com/blog/60-of-restaurant-sales-are-from-repeat-guests-heres-how-to-keep-them-coming-back'
// Resy & Toast, published 4 June 2026: Pollfish survey of 1,500 US adults fielded 2 April 2026. The page states
// "nearly half" (vs "more than double" for points or rewards), "only 30%" and "77%". It does not compare
// recognition with free food, so the section never claims that.
const REGULARS_REPORT_SOURCE = 'https://blog.resy.com/newsroom/the-regulars-report-2026-resy-toast/'
// Fictional diner sprite (public/redesign/fictional-diners.md): cells 0-5, left to right then top to bottom.
const LADDER_PORTRAITS = [3, 0, 1]
const portrait = (cell: number) => ({ backgroundPosition: `${(cell % 3) * 50}% ${Math.floor(cell / 3) * 100}%` })
const Crown = ({ size }: { size: number }) => <svg className="crown" viewBox="0 0 35 27" width={size} height={size * .78} aria-hidden="true"><path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round"/></svg>


type Tool = { id: string; label: string; eyebrow: string; title: string; body: string; points: string[] }
const lastSentence = (s: string) => s.split(/(?<=\.)\s+/).pop() ?? s

/**
 * RM20773 (Devon, 27 Nov 2026: "Yes, prepare to ship"): the page for restaurant owners, in the order the
 * partner research and the London owner roleplay found works (side-session-notes/…/RM20773-partner-page-
 * research.md, RM20773-london-owner-roleplay.md): find your own restaurant first; the money-and-rank facts
 * out of the small print; one real restaurant shown with its photos and city rank (never a small count);
 * live Maître d’ usual orders; the city with the most ranked restaurants (London today) and Devon's own
 * reviews; the steps; the FAQ; the same two actions. Every line is an approved string; all data is live,
 * from the same cached readers as the rest of the site (no Places calls, no writes).
 */
/** Which owners a partner page speaks to: London (English), Jakarta (Bahasa) or Bali (English, /partner/bali). */
export type PartnerRegion = 'london' | 'jakarta' | 'bali'

export default async function PartnerView({ locale, region }: { locale: string; region: PartnerRegion }) {
  const [t, existing, widget, places, standingsT, footer, standings, directory, maitred] = await Promise.all([
    getTranslations('PartnerRedesign'), getTranslations('Partner'), getTranslations('Redesign.widget'), getTranslations('Places'),
    getTranslations('Standings'), getTranslations('Footer'), getEatStandings(), getPlaceDirectory(), getMaitredDirectory(),
  ])
  const faqs = t.raw('faqs') as [string,string][]
  const tools = t.raw('tools') as Tool[]
  const steps = t.raw('getting_started') as [string,string][]
  const regular = places('maitredRegular')
  const ladder = t.raw('regulars_ladder') as [string,string][]
  const regStats = t.raw('regulars_stats') as [string,string][]

  // Devon, 27 Nov 2026 ("EN London, ID Jakarta"): each language features the city its owners are in; if that city
  // has no ranked page yet, the city with the most ranked restaurants. In it, the best-ranked place with three photos.
  // Bali has no single board: each area is ranked on its own (kuta-utara-bali, ubud-bali, …). The Bali page
  // features the Bali area with the most ranked restaurants, and its usual orders come from any Bali area first.
  const mostRanked = <T extends { rows: unknown[] }>(list: T[]) => [...list].sort((a, b) => b.rows.length - a.rows.length)[0] ?? null
  const baliBoards = standings.cities.filter(c => c.slug.endsWith('-bali'))
  const city = (region === 'bali' ? mostRanked(baliBoards) : standings.cities.find(c => c.slug === region || c.city.toLowerCase() === region))
    ?? mostRanked(standings.cities)
  const homeCities = new Set((region === 'bali' ? baliBoards : city ? [city] : []).map(c => c.city.toLowerCase()))
  const byId = new Map(directory.map(p => [p.placeId, p]))
  const cardRank = city ? city.rows.findIndex(r => (byId.get(r.placeId)?.meals.filter(photoAllowed).length ?? 0) >= 3) : -1
  const card = city && cardRank >= 0 ? byId.get(city.rows[cardRank].placeId) ?? null : null
  // Public web rule (Devon, RM20711): a Maître d’ is "A regular", never a name.
  // Maître d’ usual orders nearest the featured city first: that city, then the same country (Jakarta's are in
  // Tangerang and Depok today), then the rest; three at most. Each card names its own city.
  const near = (v: { where: { city: string; country: string } | null }) => !city || !v.where ? 2
    : homeCities.has(v.where.city.toLowerCase()) || (region === 'bali' && /\bbali\b/i.test(v.where.city)) ? 0 : v.where.country.toLowerCase() === city.country.toLowerCase() ? 1 : 2
  const usuals = maitred.venues.filter(v => v.notes.always && wallDish({ dish: v.notes.always, caption: '' })).map((v, i) => ({ v, i })).sort((a, b) => near(a.v) - near(b.v) || a.i - b.i).map(({ v }) => v).slice(0, 3)
  const reviews = getAllReviews()
  const src = (m: { thumb: string; src: string }) => m.thumb || thumbUrl(m.src, 480)
  const whereOf = (w: { city: string; country: string } | null) => w ? [w.city, w.country].filter(Boolean).join(', ') : ''

  return <main id="main-content" className="sx pd-page"><SiteSchema locale={locale}/>

    <section className="ch pd-hero" id="top" aria-label={t('hero')}>
      <div className="wrap split">
        <div>
          <h1 className="big xl" data-rise="">{t.rich('heroRich', { em })}</h1>
          <p className="lede" data-rise="">{t.rich('intro', {
            olo: chunks => <a href={OLO_REPEAT_GUESTS_SOURCE} style={{ textDecoration: 'underline' }}>{chunks}</a>,
          })}</p>
          <div className="pd-find" id="find" data-rise=""><FindRestaurant /></div>
          <div className="btns"><a className="btn line" href="#enquire">{t('enquire')}</a></div>
        </div>
        <figure data-pop="">
          <Image className="ph" src={localPhoto('/redesign/prawns.jpg', 520)} width={1280} height={1280} alt={t('hero_alt')} priority />
          <figcaption>{t('hero_caption')}</figcaption>
        </figure>
      </div>
      <div className="wrap pd-facts"><p>{t('offer')}</p><p>{lastSentence(faqs[0][1])}</p><p>{standingsT('how4')}</p></div>
    </section>

    {/* Devon, 1 Dec 2026: "make it pretty and hit home, this is the largest potential upside for the restaurant as
        people will want the status". Thank-yous and seeing regulars are not shipped yet, so the note says so. */}
    <section className="ch pd-reg" id="regulars" aria-label={t('regulars_label')}>
      <div className="wrap split mid">
        <div>
          <p className="pd-reg-band" data-rise="">{t('regulars_label')}</p>
          <h2 className="big" data-rise="">{t.rich('regulars_titleRich', { em })}</h2>
          <p className="lede" data-rise="">{t('regulars_intro')}</p>
        </div>
        <figure className="pd-note" data-pop="">
          <div className="pd-note-card">
            <div className="pd-note-top"><img src="/makan-icon.svg" alt="" width={28} height={28} /><span>{t('regulars_card_label')}</span></div>
            <div className="pd-note-from"><span className="pd-face" style={portrait(4)} aria-hidden="true" /><b>{t('regulars_card_from')}</b></div>
            <p>{t('regulars_card_body')}</p>
          </div>
          <figcaption>{t('regulars_card_caption')}</figcaption>
        </figure>
      </div>
      <div className="wrap">
        <h3 className="pd-reg-h3" data-rise="">{t('regulars_ladder_label')}</h3>
        <ol className="pd-ladder">{ladder.map(([title, body], i) => <li key={title} data-rise="">
          <span className="pd-ladder-face">{i === 2 ? <Crown size={26} /> : null}<span className="pd-face" style={portrait(LADDER_PORTRAITS[i])} aria-hidden="true" /></span>
          <b>{title}</b><span>{body}</span>
        </li>)}</ol>
        <ul className="pd-reg-stats">{regStats.map(([n, body]) => <li key={n} data-rise=""><b>{n}</b><span>{body}</span></li>)}</ul>
        <p className="pd-reg-src">{t.rich('regulars_sourceRich', { src: chunks => <a href={REGULARS_REPORT_SOURCE}>{chunks}</a> })}</p>
        <p className="big md pd-reg-end" data-rise="">{t.rich('regulars_endRich', { em })}</p>
        <p className="pd-reg-note">{t('regulars_note')}</p>
      </div>
    </section>

    {card && city ? <section className="ch white" id="owner-tools" aria-label={tools[0].label}>
      <div className="wrap pd-panel">
        <div><p className="band">{tools[0].eyebrow}</p><h2 className="big md">{tools[0].title}</h2><p>{tools[0].body}</p><ul>{tools[0].points.map(p => <li key={p}>{p}</li>)}</ul></div>
        <Link className="pd-shot" href={localizePath(locale, `/places/${card.slug}`)}>
          <div className="pd-meals">{card.meals.filter(photoAllowed).slice(0, 3).map(m => <figure key={m.id}><img src={src(m)} alt={m.caption ? `${m.caption}, ${card.name}` : card.name} width={480} height={480} loading="lazy" decoding="async" /></figure>)}</div>
          <div className="pd-venue"><div><b>{card.name}</b><span>{whereOf(card.where)}</span></div><div className="pd-rank">{places.rich('rankCityRich', { rank: cardRank + 1, city: city.city, em })}</div></div>
        </Link>
      </div>
    </section> : null}

    <section className="ch dark" id="partner-maitred" aria-label={t('proof_title')}>
      <div className="wrap split">
        <div>
          <h2 className="big" data-rise="">{t.rich('proof_titleRich', { em })}</h2>
          <p className="lede" data-rise="">{t('proof_intro')}</p>
          <p className="body" data-rise="">{t('proof_body')}</p>
          <p className="end" data-rise="">{t('proof_end')}</p>
        </div>
        <div>
          {usuals.map(v => <div className="pd-mditem" key={v.placeId} data-pop="">
            <div className="mdcard"><span className="mdcap">{places('maitredOrderEyebrow')}</span><span className="mddish">{v.notes.always}</span><div className="mdrow"><span className="mdav"><svg className="crown" viewBox="0 0 35 27" width="18" height="14" aria-hidden="true"><path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round"/></svg><i aria-hidden="true">{regular.charAt(0)}</i></span><span className="mdwho"><b>{regular}</b><span>Maître d’ · {v.name}{v.where?.city ? `, ${v.where.city}` : ''}</span></span></div></div>
          </div>)}
          <div className="rules" data-rise=""><h3>{widget('rulesTitle')}</h3><ul>
            <li>{t('proof_qualify')}</li>
            <li>{widget('rulesHolder')}</li>
            <li>{widget('rulesUsual')}</li>
          </ul></div>
        </div>
      </div>
    </section>

    {city ? <section className="ch peach" aria-label={standingsT('cityBoardLabel', { city: city.city })}>
      <div className="wrap split">
        <div>
          <h2 className="big" data-rise="">{t.rich('city_titleRich', { city: city.city, em })}</h2>
          <ol className="pd-ranked">{city.rows.map((r, i) => <li key={r.placeId}><span className="pd-n">{i + 1}</span><Link href={localizePath(locale, `/places/${r.slug}`)}>{r.name}</Link></li>)}</ol>
        </div>
        {reviews.length ? <div><h3 className="pd-h3">{footer('reviews')}</h3><ul className="pd-reviews">{reviews.map(r => <li key={r.slug}><Link href={localizePath(locale, `/blog/${r.slug}`)}>{r.title} →</Link></li>)}</ul></div> : null}
      </div>
    </section> : null}

    <section className="ch white" id="getting-started" aria-label={t('getting_started_title')}>
      <div className="wrap split">
        <h2 className="big" data-rise="">{t.rich('getting_started_titleRich', { em })}</h2>
        <div>
          <ul className="steps pd-steps">{steps.map(([head, body]) => <li key={head} data-read=""><b>{head}</b>{body}</li>)}</ul>
          <div className="btns"><a className="btn ink" href="#find">{existing('findTitle')}</a></div>
        </div>
      </div>
    </section>

    <section className="ch peach pt-talk" aria-label={t('offer_title')}>
      <div className="wrap">
        <div className="split faqwrap">
          <h2 className="big md" data-rise="">{t('faq_title')}</h2>
          <div className="faq">{faqs.map(([q, a], i) => <details name="partner-faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
        <h2 className="big xl" data-rise="" style={{ marginTop: '14vh' }}>{t.rich('offer_titleRich', { em })}</h2>
        <p className="lede" data-rise="" style={{ maxWidth: '44ch' }}>{t('offer_body')}</p>
        <div className="grid2 forms pd-close-forms">
          <div><h3>{existing('findTitle')}</h3><p>{existing('findBody')}</p><div className="btns"><a className="btn ink" href="#find">{existing('findTitle')}</a></div></div>
          <div id="enquire"><h3>{t('form_title')}</h3><p>{t('form_intro')}</p><PartnerForm /></div>
        </div>
      </div>
    </section>
  </main>
}
