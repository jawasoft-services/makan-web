/* eslint-disable @next/next/no-img-element -- plain <img>: the two step screens are pre-cropped 720 px WebP (images are unoptimised site-wide). */
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import { em } from '@/components/site/text'
import ShowClip from '@/components/site/ShowClip'
import PartnerForm from './PartnerForm'
import FindRestaurant from './FindRestaurant'
import './owners.css'
import './partner-show.css'

const OLO_REPEAT_GUESTS_SOURCE = 'https://www.olo.com/blog/60-of-restaurant-sales-are-from-repeat-guests-heres-how-to-keep-them-coming-back'
// The hero's orange half lands word by word (CSS only, so it plays before scripts load). Words stay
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
 *
 * Devon, 14 Dec 2026 ("so we can simplify the website further"): each block must say what Makan does for an owner,
 * whether it fits them or what to do next. Cut: the opening question, the hero photo, the points line and its Resy
 * and Toast source, the Maître d' rules box, the last two FAQs and the line above the form.
 *
 * Devon, 14 Dec 2026 (show-not-tell board, show/partner.html, words in WORDS-show-20261214.md): the page shows the
 * app. The hero has a restaurant's page in an iPhone; each step has its screen or clip; the crown section has the
 * crown clip in place of the live usual-order cards; a new block puts the first sentence of the live Discover FAQ
 * answer over the feed and map clips. Every word and every live behaviour (search, form, Olo link, FAQ, schema,
 * count-up) is unchanged; the steps' numbers are dropped, as on the board. partner-show.css has the layout.
 */
/** Which owners a partner page speaks to: London (English), Jakarta (Bahasa) or Bali (English, /partner/bali). */
export type PartnerRegion = 'london' | 'jakarta' | 'bali'

/** An iPhone frame cut off at the bottom, the clip flush with the top of the screen under the Dynamic Island. */
const Phone = ({ locale, name, show, eager }: { locale: string; name: Parameters<typeof ShowClip>[0]['name']; show: number; eager?: boolean }) => (
  <div className="ps-phone" style={{ ['--show' as string]: show }}>
    <div className="ps-scr"><span className="ps-island" aria-hidden="true" /><ShowClip locale={locale} name={name} eager={eager} /></div>
  </div>
)

// The region still picks the page's address and metadata (page.tsx, bali/page.tsx); the board's layout is the same
// for every region.
export default async function PartnerView({ locale }: { locale: string; region: PartnerRegion }) {
  const t = await getTranslations('PartnerRedesign')
  // Devon, 14 Dec 2026 ("so we can simplify the website further"): the first two questions only.
  const faqs = (t.raw('faqs') as [string,string][]).slice(0, 2)
  // "Free to appear." in bold, the rest after it.
  const offer = t('offer').split(/(?<=\.)\s+/)
  const steps = t.raw('getting_started') as [string,string][]
  // The caption over the feed and map phones is the first sentence of the live Discover FAQ answer (no new words).
  const reach = (t.raw('faqs') as [string,string][])[1][1].split(/(?<=\.)\s+/)[0]
  // Devon, 15 Dec 2026 ("add your whole menu visual is not relevant?"): each step shows that step in the real app,
  // in the page's language: the "Do you run this restaurant?" claim screen, a restaurant page's menu with prices,
  // then the regulars table. Every step's picture sits in the same box, whole, so nothing is cut off. The words come
  // first and the picture below, and phones stack the three steps: of five layouts the eye predictor scored, this one
  // led the eye through steps 1, 2 and 3 in order on a phone (side-session-notes, partner steps board).
  const lang = locale === 'id' ? 'id' : 'en'
  const stepMedia = [
    <div className="ps-step-media" key="claim"><img src={`/partner-show/claim-${lang}.webp`} alt="" width={720} height={650} loading="lazy" decoding="async" /></div>,
    <div className="ps-step-media" key="menu"><img src={`/partner-show/menu-${lang}.webp`} alt="" width={720} height={773} loading="lazy" decoding="async" /></div>,
    <div className="ps-step-media ps-step-card" key="regulars"><ShowClip locale={locale} name="04-Leaderboard" /></div>,
  ]

  return <main id="main-content" className="sx pd-page ps-page"><SiteSchema locale={locale}/>

    <section className="ps-hero ps-wrap" id="top" aria-label={t('hero')}>
      <div className="ps-hero-text">
        <h1 className="ps-h1" data-rise="">{t.rich('heroRich', { em: sting })}</h1>
        <p className="ps-lede" data-rise="">{t('intro')}</p>
        <div className="ps-find" id="find" data-rise=""><FindRestaurant /></div>
        <p className="ps-free"><b>{offer[0]}</b> {offer.slice(1).join(' ')}</p>
      </div>
      <Phone locale={locale} name="18-Swipe-dishes" show={660} eager />
    </section>

    <section className="ps-band" aria-labelledby="pd-stat-title">
      <div className="ps-wrap">
        <p className="ps-stat" aria-hidden="true"><span data-rise="" data-count={parseInt(t('stat_value'), 10)} data-suffix="%">{t('stat_value')}</span></p>
        <h2 className="ps-h2 ps-stat-title" id="pd-stat-title" data-rise=""><span className="sr-only">{t('stat_value')} </span>{t.rich('stat_titleRich', { em })}</h2>
        <p className="ps-src">{t.rich('stat_srcRich', { src: chunks => <a href={OLO_REPEAT_GUESTS_SOURCE}>{chunks}</a> })}</p>
      </div>
    </section>

    {/* Devon, 5 Dec 2026: what the owner does next (claim, add the menu, invite regulars) comes straight after why
        regulars matter. */}
    <section className="ps-section" id="getting-started" aria-labelledby="pd-steps-title">
      <div className="ps-wrap">
        <h2 className="ps-h2" id="pd-steps-title" data-rise="">{t.rich('getting_started_titleRich', { em })}</h2>
        <ol className="ps-steps">{steps.map(([head, body], i) => <li key={head}><b>{head}</b><p>{body}</p>{stepMedia[i]}</li>)}</ol>
        {/* Devon, 5 Dec 2026: the 2.0.1 earned-trial rule, in the 28 Oct approved words, shown before 2.0.1 ships. */}
        <p className="ps-trial" data-rise="">{t('pro_trial')}</p>
      </div>
    </section>

    <section className="ps-dark dark" id="partner-maitred" aria-label={t('proof_title')}>
      <div className="ps-wrap ps-split">
        <div>
          <h2 className="ps-h2" data-rise="">{t.rich('proof_titleRich', { em })}</h2>
          <p className="ps-crown-intro" data-rise="">{t('proof_intro')}</p>
        </div>
        <div className="ps-tile ps-crownbg"><ShowClip locale={locale} name="32-Crown" /></div>
      </div>
    </section>

    {/* The first sentence of the live Discover FAQ answer, over the feed and the map (Devon, 14 Dec 2026). */}
    <section className="ps-section">
      <div className="ps-wrap ps-split">
        <p className="ps-h3">{reach}</p>
        <div className="ps-duo">
          <Phone locale={locale} name="01-Scroll-and-Crave" show={640} />
          <Phone locale={locale} name="14-Explore" show={640} />
        </div>
      </div>
    </section>

    {/* Honest answer first ("Can Makan guarantee more customers?"), then the ask with a real reason. */}
    <section className="ps-band pt-talk" aria-labelledby="pd-close-title">
      <div className="ps-wrap ps-split ps-close">
        <div className="ps-faq">
          <h2 className="ps-h2 ps-md" data-rise="">{t('faq_title')}</h2>
          {faqs.map(([q, a], i) => <details name="partner-faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
        <div id="enquire">
          <h2 className="ps-h2 ps-md" id="pd-close-title" data-rise="">{t.rich('offer_titleRich', { em })}</h2>
          <div className="ps-form"><PartnerForm /></div>
        </div>
      </div>
    </section>
  </main>
}
