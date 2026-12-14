import { getTranslations } from 'next-intl/server'
import Image from 'next/image'
import SiteSchema from '@/components/SiteSchema'
import { em } from '@/components/site/text'
import { getEatStandings } from '@/lib/eat-standings'
import { getMaitredDirectory } from '@/lib/maitred'
import { wallDish } from '@/lib/dish-wall'
import PartnerForm from './PartnerForm'
import FindRestaurant from './FindRestaurant'
import { localPhoto } from '@/lib/local-photo'
import './owners.css'

const OLO_REPEAT_GUESTS_SOURCE = 'https://www.olo.com/blog/60-of-restaurant-sales-are-from-repeat-guests-heres-how-to-keep-them-coming-back'
// Resy & Toast, published 4 June 2026: Pollfish survey of 1,500 US adults fielded 2 April 2026. The page states
// "nearly half" (vs "more than double" for points or rewards), "only 30%" and "77%". It does not compare
// recognition with free food, so the section never claims that.
const REGULARS_REPORT_SOURCE = 'https://blog.resy.com/newsroom/the-regulars-report-2026-resy-toast/'
// The hero's orange half lands word by word after the quote (CSS only, so it plays before scripts load). Words stay
// inline-blocks so the line still wraps; reduced motion shows them at once (owners.css).
const sting = (chunks: React.ReactNode) => {
  const text = (Array.isArray(chunks) ? chunks : [chunks]).filter(c => typeof c === 'string').join('')
  if (!text) return <em>{chunks}</em>
  return <em className="pd-sting">{text.split(' ').map((w, i, all) => <span key={i} className="pd-w" style={{ ['--i' as string]: i }}>{w}{i < all.length - 1 ? ' ' : ''}</span>)}</em>
}



/**
 * RM20773 (Devon, 27 Nov 2026: "Yes, prepare to ship"): the page for restaurant owners, in the order the
 * partner research and the London owner roleplay found works (side-session-notes/…/RM20773-partner-page-
 * research.md, RM20773-london-owner-roleplay.md): find your own restaurant first; the money-and-rank facts
 * out of the small print; one real restaurant shown with its photos and city rank (never a small count);
 * live Maître d’ usual orders; the city with the most ranked restaurants (London today) and Devon's own
 * reviews; the steps; the FAQ; the same two actions. Every line is an approved string; all data is live,
 * from the same cached readers as the rest of the site (no Places calls, no writes).
 *
 * Devon, 5 Dec 2026 (claim-first plan): the page stays on the owner's problem (hospitality doesn't end at the
 * door) and claiming free in the app is the one main action. "Talk to Devon" leaves the hero; the form stays as
 * the "Can't find it?" fallback and the way to send a menu. Order: hero, the money stake, your regulars, the
 * three steps (claim, add your whole menu, invite regulars) with the 2.0.1 trial line, then the Maître d' crown,
 * the city board, your food, the FAQ and form. Word ledger: strategy/website-direction-2026-11-25/
 * PARTNER-WORD-LEDGER-2026-12-05.md.
 *
 * Devon, 14 Dec 2026 (website simplify, partner trim): "Your regulars", the city board with reviews and "Your
 * food. In the picture." left the page, so it reads in about half the length. Order now: hero, the money stake
 * (with the Resy and Toast source under the claim it backs), the three steps, the Maître d' crown, the FAQ and
 * form. The featured city still orders the Maître d’ usuals.
 *
 * Devon, 14 Dec 2026 ("edge cases dont have to be explicitly said how we handle it"): the page states the plain
 * concept only. Cut: the claim check, the qualifying-days and tie rules, the visibility-choices line, "where the
 * tool is available" and the reward rule in the FAQ. The rules still apply in the app.
 */
/** Which owners a partner page speaks to: London (English), Jakarta (Bahasa) or Bali (English, /partner/bali). */
export type PartnerRegion = 'london' | 'jakarta' | 'bali'

export default async function PartnerView({ locale, region }: { locale: string; region: PartnerRegion }) {
  const [t, widget, places, standings, maitred] = await Promise.all([
    getTranslations('PartnerRedesign'), getTranslations('Redesign.widget'), getTranslations('Places'),
    getEatStandings(), getMaitredDirectory(),
  ])
  const faqs = t.raw('faqs') as [string,string][]
  // "Free to appear." in bold, the rest after it.
  const offer = t('offer').split(/(?<=\.)\s+/)
  const steps = t.raw('getting_started') as [string,string][]
  const regular = places('maitredRegular')

  // Devon, 27 Nov 2026 ("EN London, ID Jakarta"): each language features the city its owners are in; if that city
  // has no ranked page yet, the city with the most ranked restaurants.
  // Bali has no single board: each area is ranked on its own (kuta-utara-bali, ubud-bali, …). The Bali page
  // features the Bali area with the most ranked restaurants, and its usual orders come from any Bali area first.
  const mostRanked = <T extends { rows: unknown[] }>(list: T[]) => [...list].sort((a, b) => b.rows.length - a.rows.length)[0] ?? null
  const baliBoards = standings.cities.filter(c => c.slug.endsWith('-bali'))
  const city = (region === 'bali' ? mostRanked(baliBoards) : standings.cities.find(c => c.slug === region || c.city.toLowerCase() === region))
    ?? mostRanked(standings.cities)
  const homeCities = new Set((region === 'bali' ? baliBoards : city ? [city] : []).map(c => c.city.toLowerCase()))
  // Public web rule (Devon, RM20711): a Maître d’ is "A regular", never a name.
  // Maître d’ usual orders nearest the featured city first: that city, then the same country (Jakarta's are in
  // Tangerang and Depok today), then the rest; three at most. Each card names its own city.
  const near = (v: { where: { city: string; country: string } | null }) => !city || !v.where ? 2
    : homeCities.has(v.where.city.toLowerCase()) || (region === 'bali' && /\bbali\b/i.test(v.where.city)) ? 0 : v.where.country.toLowerCase() === city.country.toLowerCase() ? 1 : 2
  const usuals = maitred.venues.filter(v => v.notes.always && wallDish({ dish: v.notes.always, caption: '' })).map((v, i) => ({ v, i })).sort((a, b) => near(a.v) - near(b.v) || a.i - b.i).map(({ v }) => v).slice(0, 3)

  return <main id="main-content" className="sx pd-page"><SiteSchema locale={locale}/>

    <section className="ch pd-hero" id="top" aria-label={t('hero')}>
      <div className="wrap split">
        <div>
          <p className="pd-q" data-rise="">{t('hero_q')}</p>
          <h1 className="big xl" data-rise="">{t.rich('heroRich', { em: sting })}</h1>
          <p className="lede" data-rise="">{t('intro')}</p>
          <div className="pd-find" id="find" data-rise=""><FindRestaurant /></div>
          <p className="pd-free"><b>{offer[0]}</b> {offer.slice(1).join(' ')}</p>
        </div>
        <figure data-pop="">
          <Image className="ph" src={localPhoto('/redesign/prawns.jpg', 520)} width={1280} height={1280} alt={t('hero_alt')} loading="eager" fetchPriority="high" />
          <figcaption>{t('hero_caption')}</figcaption>
        </figure>
      </div>
    </section>

    {/* Approved 2 Dec 2026 (PARTNER-WORD-LEDGER): the money stake, then "so what most people do" (points), which the
        Regulars section answers with the Resy and Toast survey. */}
    <section className="ch white pd-truth" aria-labelledby="pd-stat-title">
      <div className="wrap">
        <p className="pd-stat" aria-hidden="true"><span data-rise="" data-count={parseInt(t('stat_value'), 10)} data-suffix="%">{t('stat_value')}</span></p>
        <h2 className="big" id="pd-stat-title" data-rise=""><span className="sr-only">{t('stat_value')} </span>{t.rich('stat_titleRich', { em })}</h2>
        <p className="pd-src">{t.rich('stat_srcRich', { src: chunks => <a href={OLO_REPEAT_GUESTS_SOURCE}>{chunks}</a> })}</p>
        <p className="pd-most" data-rise="">{t.rich('stat_mostRich', { b: chunks => <b>{chunks}</b> })}</p>
        <p className="pd-src">{t.rich('regulars_sourceRich', { src: chunks => <a href={REGULARS_REPORT_SOURCE}>{chunks}</a> })}</p>
      </div>
    </section>

    {/* Devon, 5 Dec 2026: what the owner does next (claim, add the menu, invite regulars) comes straight after why
        regulars matter, before the Maître d' and the food. */}
    <section className="ch white" id="getting-started" aria-labelledby="pd-steps-title">
      <div className="wrap">
        <h2 className="big" id="pd-steps-title" data-rise="">{t.rich('getting_started_titleRich', { em })}</h2>
        <ol className="pd-steps3">{steps.map(([head, body], i) => <li key={head} data-rise=""><span className="pd-step-n" aria-hidden="true" data-pop="" style={{ ['--d' as string]: `${i * .15}s` }}>{i + 1}</span><b>{head}</b><p>{body}</p></li>)}</ol>
        {/* Devon, 5 Dec 2026: the 2.0.1 earned-trial rule, in the 28 Oct approved words, shown before 2.0.1 ships. */}
        <p className="pd-trial" data-rise="">{t('pro_trial')}</p>
      </div>
    </section>


    <section className="ch dark" id="partner-maitred" aria-label={t('proof_title')}>
      <div className="wrap split">
        <div>
          <h2 className="big" data-rise="">{t.rich('proof_titleRich', { em })}</h2>
          <p className="lede" data-rise="">{t('proof_intro')}</p>
        </div>
        <div>
          {usuals.map(v => <div className="pd-mditem" key={v.placeId} data-pop="">
            <div className="mdcard"><span className="mdcap">{places('maitredOrderEyebrow')}</span><span className="mddish">{v.notes.always}</span><div className="mdrow"><span className="mdav"><svg className="crown" viewBox="0 0 35 27" width="18" height="14" aria-hidden="true"><path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round"/></svg><i aria-hidden="true">{regular.charAt(0)}</i></span><span className="mdwho"><b>{regular}</b><span>Maître d’ · {v.name}{v.where?.city ? `, ${v.where.city}` : ''}</span></span></div></div>
          </div>)}
          <div className="rules" data-rise=""><h3>{widget('rulesTitle')}</h3><ul>
            <li>{widget('rulesUsual')}</li>
          </ul></div>
        </div>
      </div>
    </section>


    {/* Honest answer first ("Can Makan guarantee more customers?"), then the ask with a real reason. */}
    <section className="ch peach pt-talk" aria-labelledby="pd-close-title">
      <div className="wrap split pd-close">
        <div>
          <h2 className="big md" data-rise="">{t('faq_title')}</h2>
          <div className="faq">{faqs.map(([q, a], i) => <details name="partner-faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
        <div id="enquire">
          <h2 className="big md" id="pd-close-title" data-rise="">{t.rich('offer_titleRich', { em })}</h2>
          <p className="lede" data-rise="">{t('offer_body')}</p>
          <PartnerForm />
        </div>
      </div>
    </section>
  </main>
}
