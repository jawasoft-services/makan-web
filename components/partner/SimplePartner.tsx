/* eslint-disable @next/next/no-img-element -- plain <img>: the step screens are pre-cropped 720 px WebP (images are unoptimised site-wide). */
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import ProofCount from '@/components/home/ProofCount'
import { emphText } from '@/lib/emphasis'
import { getMealCount, getPlaceStats } from '@/lib/makan-stats'
import { FALLBACK_PLACE_STATS } from '@/lib/aggregates/types'
import PartnerForm from '@/app/[locale]/partner/PartnerForm'
import FindRestaurant, { FindLink } from '@/app/[locale]/partner/FindRestaurant'
import { APP_WORDS, sampleFor } from './pro-sample'
import { Piece } from './ProScreens'
import SayThanksDemo from './SayThanksDemo'
import styles from './SimplePartner.module.css'
import '@/app/[locale]/partner/owners.css'

/** Which owners a partner page speaks to: London (English), Jakarta (Bahasa) or Bali (English, /partner/bali). */
export type PartnerRegion = 'london' | 'jakarta' | 'bali'

const NIQ_CLOSURES_SOURCE = 'https://nielseniq.com/global/en/news-center/2026/hospitality-loses-19-licensed-premises-a-week-ahead-of-crunch-christmas/'
const OLO_REPEAT_GUESTS_SOURCE = 'https://www.olo.com/blog/60-of-restaurant-sales-are-from-repeat-guests-heres-how-to-keep-them-coming-back'
// Resy & Toast, published 4 June 2026: Pollfish survey of 1,500 US adults fielded 2 April 2026.
const REGULARS_REPORT_SOURCE = 'https://blog.resy.com/newsroom/the-regulars-report-2026-resy-toast/'
// The 32% return figure is on Toast's page about the same survey (checked 18 Dec 2026), not on the Resy page.
const RECOGNITION_RETURN_SOURCE = 'https://pos.toasttab.com/blog/data/restaurant-guest-recognition'

// Devon, 16 Dec 2026: the words a 20-persona read found carry the hero line (attention-20261216/PERSONA-EMPHASIS.md).
const PICK_INTRO = { en: 'your top regular', id: 'pelanggan tetap teratasmu' }

const em = (chunks: React.ReactNode) => <em>{chunks}</em>
const b = (chunks: React.ReactNode) => <b>{chunks}</b>
// The hero's orange half lands word by word (CSS only, so it plays before scripts load); reduced motion shows it at once.
const sting = (chunks: React.ReactNode) => {
  const text = (Array.isArray(chunks) ? chunks : [chunks]).filter(c => typeof c === 'string').join('')
  if (!text) return <em>{chunks}</em>
  return <em className={styles.sting}>{text.split(' ').map((w, i, all) => <span key={i} style={{ ['--i' as string]: i }}>{w}{i < all.length - 1 ? ' ' : ''}</span>)}</em>
}

/**
 * The For restaurants page as a Makan Pro upsell (Devon, 16 Dec 2026: plan "yes, all recs", words "Approve all 26";
 * analysis/website-positioning-20261215/partner-pro-20261216: PLAN.md, WORDS.md, mock/). Claiming free stays the way in;
 * the page then sells Pro, led by thanking a regular. It wears the home page's system (SimpleHome): cream, Fraunces titles
 * with one orange phrase, Plus Jakarta body, iPhone frames, and one dark band, kept for Say thanks so Pro's main feature
 * is the page's peak.
 *
 * Order: hero (search and claim, "Free to appear. No commission.", the Pro link, the two thank-you phones, the home
 * page's counts); why regulars stay; Say thanks (computers press Send, phones watch it play); know your regulars (the
 * dashboard and the crown); what your dishes say; Free and Pro; three steps; the money stake; what Pro never does; fair
 * questions; the form.
 *
 * Words come only from the approved `PartnerRedesign` keys, N1-N26, the home page's count labels and the app's own
 * strings (pro-sample.ts). Pro billing is not live: the price says "when paid Pro launches" and the offer today is
 * "Pro is on us while we launch." London shows pounds; the Bahasa page and the English Bali page show rupiah (Devon,
 * 16 Dec 2026). Search, the form, the FAQ, the count-up and the London-only closures line behave as before.
 */
export default async function SimplePartner({ locale, region }: { locale: string; region: PartnerRegion }) {
  const [t, agr, site] = await Promise.all([
    getTranslations({ locale, namespace: 'PartnerRedesign' }),
    getTranslations({ locale, namespace: 'Agr' }),
    getTranslations({ locale, namespace: 'Redesign' }),
  ])
  const lang = locale === 'id' ? 'id' : 'en'
  const w = APP_WORDS[lang]
  const s = sampleFor(region)
  const caption = t('regulars_card_caption')

  // The home page's traction counts, from the same cached reads (no extra Firestore or Places cost). Each hides when it
  // cannot be read; the fallback floor is never shown as a count.
  const [mealCount, placeStats] = await Promise.all([getMealCount(), getPlaceStats()])
  const proofMeals = mealCount !== null && mealCount >= 100 ? Math.floor(mealCount / 100) * 100 : null
  const venues = placeStats === FALLBACK_PLACE_STATS ? 0 : placeStats.places
  const proofVenues = venues >= 100 ? Math.floor(venues / 10) * 10 : venues > 0 ? venues : null

  // Risk off first (urgency research, 17 Dec 2026): free, no card, no commission.
  const offer = t('offer_risk').split(/(?<=\.)\s+/)
  // London shows a UK claim screen and menu in pounds (makan-devel demo venue "Sample Kitchen", 17 Dec 2026); Bali and
  // Bahasa keep the Bali pictures in rupiah.
  const shots = region === 'london' ? 'uk' : lang
  // Honest urgency (Devon, 17 Dec 2026): everyone who joins while Pro is free keeps the founding price for life, shown
  // with its amount (3 Dec business decisions: £19.99 / Rp399rb, 90 days' notice before Pro costs anything).
  const founding = t('join_now')
  const foundingPrice = t('founding_price', { price: region === 'london' ? t('founding_gbp') : t('founding_idr') })
  const steps = t.raw('getting_started') as [string, string][]
  const rules = t.raw('thanks_rules') as [string, string][]
  // Devon, 17 Dec 2026: the FAQ keeps selling. Every answer ends on what Pro gives the owner or on the free launch,
  // never on a reason to leave; the strongest come first (FAQ-UPSELL-20261217.md, approved).
  const faqs = t.raw('faqs_sell') as [string, string][]
  const price = region === 'london' ? t('pro_price') : t('pro_price_idr')
  // Real app screens (Devon, 17 Dec 2026, "1:1 with what will show on the app"), captured from a seeded MakanDev venue
  // for every region, each in an iPhone frame (Devon, 18 Dec 2026).
  const real = `/partner-show/${region === 'london' ? 'uk' : region === 'jakarta' ? 'id' : 'bali'}`
  // The diner's side is the venue thank-you screen from PR #494 (Devon, 17 Dec 2026), captured in every region.
  const thanksShots = { compose: `${real}/01-compose.webp`, sent: `${real}/02-sent.webp`, thanks: `${real}/03-diner-joy.webp` }
  const stepMedia = [
    <img key="claim" src={`/partner-show/claim-${shots}.webp`} alt="" width={720} height={650} loading="lazy" decoding="async" />,
    <img key="menu" src={`/partner-show/menu-${shots}.webp`} alt="" width={720} height={773} loading="lazy" decoding="async" />,
    <img key="regulars" src={`${real}/04-regulars-step.webp`} alt="" width={780} height={620} loading="lazy" decoding="async" />,
  ]

  return (
    <main id="main-content" className={`sx pd-page ${styles.page}`}>
      <SiteSchema locale={locale} page={{
        path: region === 'bali' ? '/partner/bali' : '/partner',
        name: t('hero'), questions: faqs.map(([q, a]) => ({ q, a })),
      }} />

      {/* 1. Hero */}
      <section id="top" className={styles.hero} aria-label={t('hero')}>
        <div className={`${styles.wrap} ${styles.split} ${styles.heroGrid}`}>
          {/* Hick's law (Devon, 17 Dec 2026, "one box, no dead end"): the biggest upside first, then one field and one
              button. The button points to the claim and falls back to the sign-up form when the search finds nothing
              (Devon, 18 Dec 2026, "Point to claim"; FindRestaurant). Every other "Get Pro free" leads back here. */}
          <div>
            <p className={styles.upside}>{t('pro_now')}</p>
            <h1 className={styles.h1}>{t.rich('heroRich', { em: sting })}</h1>
            <div className={styles.find} id="find"><FindRestaurant cta={t('get_pro')} /></div>
            {/* Honest urgency (Devon, 17 Dec 2026, "join-early lines"): the founding price is for restaurants that join
                early. It sits under the button here and beside Send in the form. */}
            <p className={styles.early}>{founding}</p>
            <p className={styles.lede}>{emphText(t('intro'), PICK_INTRO[lang], false)}</p>
            <p className={styles.free}><b>{offer[0]}</b> {offer.slice(1).join(' ')}</p>
          </div>
          <div>
            {/* One screen, shown at app size (Devon, 18 Dec 2026: "the visuals are way too small"). The owner's side is in
                the demo right below. */}
            <div className={`${styles.pieces} ${styles.heroPieces}`}>
              <Piece src={thanksShots.thanks} eager />
            </div>
            <p className={styles.label}>{caption}</p>
          </div>
        </div>
        {proofMeals !== null || proofVenues !== null ? (
          <div className={styles.wrap}>
            <div className={styles.counts}>
              {proofMeals !== null ? <p><b><ProofCount value={proofMeals} locale={locale} plus /></b><span>{site('meallabel')}</span></p> : null}
              {proofVenues !== null ? <p><b><ProofCount value={proofVenues} locale={locale} plus={venues >= 100} /></b><span>{agr('home.proofPlaces')}</span></p> : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* 2. Why regulars stay: the host moment, then the Resy and Toast finding it rests on. */}
      <section className={styles.band} aria-labelledby="pp-host">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div>
            <p className={styles.cap}>{t('host_label')}</p>
            <h2 id="pp-host" className={`${styles.h2} ${styles.afterCap}`}>{t.rich('host_titleRich', { em })}</h2>
            <p className={styles.lede}>{t('host_body')}</p>
          </div>
          <div>
            <p className={styles.h3}>{t.rich('stat_mostRich', { b })}</p>
            <p className={styles.src}>{t.rich('regulars_sourceRich', { src: chunks => <a href={REGULARS_REPORT_SOURCE}>{chunks}</a> })}</p>
          </div>
        </div>
      </section>

      {/* 3. Say thanks: the page's one dark band. */}
      <section id="pro" className={`${styles.dark} dark`} aria-labelledby="pp-thanks">
        <div className={styles.wrap}>
          <p className={styles.cap}>{t('pro_cap')}</p>
          <h2 id="pp-thanks" className={`${styles.h2} ${styles.afterCap} ${styles.narrow}`}>{t.rich('thanks_titleRich', { em })}</h2>
          <SayThanksDemo w={w} s={s} caption={caption} claim={t('thanks_claim')} countNote={t('thanks_count')} shots={thanksShots}
            stat={<div className={styles.thanksStat}><p>{t('thanks_return')}</p><p className={styles.src}>{t.rich('regulars_sourceRich', { src: chunks => <a href={RECOGNITION_RETURN_SOURCE}>{chunks}</a> })}</p></div>} />
          <ul className={styles.rules}>{rules.map(([head, body]) => <li key={head}><b>{head}</b>{body}</li>)}</ul>
        </div>
      </section>

      {/* 4. Know your regulars: the crown, then the dashboard. */}
      <section id="partner-maitred" className={styles.section} aria-labelledby="pp-crown">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div>
            <p className={styles.cap}>{t('regulars_cap')}</p>
            <h2 id="pp-crown" className={`${styles.h2} ${styles.afterCap}`}>{t.rich('proof_titleRich', { em })}</h2>
            <p className={styles.lede}>{emphText(t('proof_intro'), lang === 'id' ? 'gelar Maître d’' : 'Maître d’ title', false)}</p>
            <div className={styles.crown}><Piece src={`${real}/06-crown.webp`} bottom={1336} /></div>
          </div>
          <figure className={styles.fig}>
            <div className={styles.pieces}>
              <Piece src={`${real}/04-dashboard.webp`} />
            </div>
            <figcaption className={styles.label}>{t('dashboard_label')} {caption}</figcaption>
          </figure>
        </div>
      </section>

      {/* 5. What your dishes say */}
      <section className={styles.band} aria-labelledby="pp-dishes">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div>
            <p className={styles.cap}>{t('dishes_cap')}</p>
            <h2 id="pp-dishes" className={`${styles.h2} ${styles.afterCap} ${styles.h2s}`}>{t.rich('dishes_titleRich', { em })}</h2>
            <p className={styles.lede}>{t('dishes_body')}</p>
          </div>
          <figure className={styles.fig}>
            <div className={styles.pieces}>
              <Piece src={`${real}/${region === 'london' ? '05-dishes' : '05b-maitred-and-photos'}.webp`} />
            </div>
            <figcaption className={styles.label}>{caption}</figcaption>
          </figure>
        </div>
      </section>

      {/* 6. Free and Pro: Square's order (price, founding price, today's offer). */}
      <section className={styles.section} aria-labelledby="pp-plans">
        <div className={styles.wrap}>
          <h2 id="pp-plans" className={styles.h2}>{t.rich('plans_titleRich', { em })}</h2>
          <div className={styles.plans}>
            <div className={styles.plan}>
              <h3>{w.planFree}</h3><p className={styles.lead}>{t('plan_free_lead')}</p>
              <ul>{(t.raw('plan_free') as string[]).map(x => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className={`${styles.plan} ${styles.pro}`}>
              <h3>{w.planPro}</h3><p className={styles.lead}>{t('plan_pro_lead')}</p>
              <ul>{(t.raw('plan_pro') as string[]).map(x => <li key={x}>{x}</li>)}</ul>
              <div className={styles.price}>
                <p><b>{price}</b><span>{t('pro_price_line')}</span></p>
                <p className={styles.foundingLine}>{foundingPrice}</p>
                <p className={styles.now}>{t('free_notice')}</p>
                <FindLink className={`btn or ${styles.planCta}`}>{t('get_pro')}</FindLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Start free: three steps */}
      <section id="getting-started" className={styles.band} aria-labelledby="pp-steps">
        <div className={styles.wrap}>
          <h2 id="pp-steps" className={styles.h2}>{t.rich('getting_started_titleRich', { em })}</h2>
          {/* One path (Devon, 17 Dec 2026, persona read): step 1 is the same "Get Pro free" button, not "claim it in the
              Makan app", so owners never choose between the app and the form. It goes to the search at the top, where
              the claim starts (Devon, 18 Dec 2026, "Point to claim"). */}
          <ol className={styles.steps}>{steps.map(([head, body], i) => <li key={head}><b>{head}</b>{i === 0
            ? <p><FindLink className={`btn or ${styles.stepCta}`}>{t('get_pro')}</FindLink></p>
            : <p>{body}</p>}<div className={styles.pic}>{stepMedia[i]}</div></li>)}</ol>
        </div>
      </section>

      {/* 8. The money stake. The closures count is a dated UK figure, so London only. */}
      <section className={styles.section} aria-labelledby="pp-stat">
        <div className={styles.wrap}>
          {region === 'london' && t.has('closures') ? <p className={styles.closures}>{t('closures')}<span className={styles.src}>{t.rich('closures_srcRich', { src: chunks => <a href={NIQ_CLOSURES_SOURCE}>{chunks}</a> })}</span></p> : null}
          <div className={styles.money}>
            <p className={styles.stat} aria-hidden="true"><span data-count={parseInt(t('stat_value'), 10)} data-suffix="%">{t('stat_value')}</span></p>
            <h2 id="pp-stat" className={styles.h2}><span className="sr-only">{t('stat_value')} </span>{t.rich('stat_titleRich', { em })}</h2>
          </div>
          <p className={styles.src}>{t.rich('stat_srcRich', { src: chunks => <a href={OLO_REPEAT_GUESTS_SOURCE}>{chunks}</a> })}</p>
        </div>
      </section>

      {/* 9. What Pro never does */}
      <section className={styles.band} aria-labelledby="pp-never">
        <div className={`${styles.wrap} ${styles.promise}`}>
          <h2 id="pp-never" className={styles.h2}>{t.rich('never_titleRich', { em })}</h2>
          <div>{(t.raw('never_lines') as string[]).map(x => <p key={x}>{x}</p>)}</div>
        </div>
      </section>

      {/* 10 and 11. Fair questions, then the form. */}
      <section className={styles.section} aria-labelledby="pp-close">
        <div className={`${styles.wrap} ${styles.split} ${styles.close}`}>
          <div className={styles.faq}>
            <h2 className={`${styles.h2} ${styles.h2m}`}>{t('faq_title')}</h2>
            {faqs.map(([q, a], i) => <details name="partner-faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
          <div id="enquire">
            {/* The heading matches the button that brings owners here (Devon, 17 Dec 2026). */}
            <h2 id="pp-close" className={`${styles.h2} ${styles.h2m}`}>{t('form_title')}</h2>
            <div className={styles.form}><PartnerForm urgency={founding} whatsapp={region !== 'london'} handover /></div>
          </div>
        </div>
      </section>
    </main>
  )
}
