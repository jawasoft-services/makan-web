import Image from 'next/image'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { siteHref } from '@/components/site/routes'
import type { MaitredPlaceState } from '@/lib/maitred'
import type { MakanPick } from '@/lib/makan-pick'
import { getVerifiedMenuPrice } from '@/lib/verified-menu-price'

const crown = (className?: string) => <svg className={className} viewBox="0 0 35 27" width="18" height="14" aria-hidden="true"><path d="M4 7 L11 12 L17 3 L23 12 L31 6 L28 21 Q17 24 7 21 Z" fill="#FF9932" stroke="#FF9932" strokeWidth="2" strokeLinejoin="round" /></svg>

const NOTE_MISSING_MEALS = 4

/** A public meal photo of the dish the card names (lib/pick-photo.ts), never of another dish. */
export interface DishPhoto { src: string; alt: string; href: string; username: string }

/**
 * A place page's one answer card (Devon, 22 Dec 2026, "Build A plus list"; board output/makan-pick-redraw-20261222), after
 * the app's DishMaitredCard: the dish's own photo when there is one, "What to order here", the dish, whose pick it is, and
 * the crown in one line. The dish is the Maître d’'s published usual, else the Makan pick. With neither, a written visit's
 * order stands in, else one honest line. With no photo a short dish name takes the display size.
 *
 * Public web rule (Devon, RM20711): the holder is "A regular", never a name. The crown line says "No one has the crown yet"
 * only where that is known: an open title, or a Makan pick, which is never shown where someone holds it (lib/makan-pick.ts).
 */
export default async function PlaceDishCard({ locale, state, pick, photo, mealCount, review }: {
  locale: string; state: MaitredPlaceState; pick: MakanPick | null; photo: DishPhoto | null; mealCount: number
  review?: { author: string; summary: string }
}) {
  const [t, share, empty] = await Promise.all([
    getTranslations({ locale, namespace: 'Places' }), getTranslations({ locale, namespace: 'SharePages' }), getTranslations({ locale, namespace: 'Decision.FirstDay' }),
  ])
  const regular = t('maitredRegular')
  const held = state.status === 'held' ? state.venue : null
  const usual = held && held.notes.always ? held : null
  const dish = usual ? usual.notes.always : pick?.name ?? ''
  const menuPrice = usual ? getVerifiedMenuPrice(usual.slug, usual.notes.always) : null
  const extras = usual ? [
    { label: t('maitredAnother'), body: usual.notes.another },
    { label: t('maitredWhy'), body: usual.notes.why },
    { label: t('maitredTip'), body: usual.notes.tip },
  ].filter(e => e.body) : []
  // From four meals with the title open, what is missing is a regular's note, not meals (Devon, 24 Dec 2026).
  const noNote = held || (state.status === 'vacant' && mealCount >= NOTE_MISSING_MEALS)
  const crownLine = state.status === 'disabled' ? t('maitredDisabled') : state.status === 'unresolved' ? t('maitredUnresolved')
    : state.status === 'vacant' || (pick && !held) ? t('noCrown') : ''

  return <section className="mdcard pk-dish" aria-labelledby="what-to-order" data-pop="" data-no-dish={dish ? undefined : ''} data-held={usual ? '' : undefined}>
    {dish && photo ? <Link className="pk-photo" href={photo.href} prefetch={false}>
      <Image src={photo.src} alt={photo.alt} width={720} height={720} sizes="(max-width: 820px) 92vw, 520px" loading="eager" fetchPriority="high" />
      {photo.username ? <span>@{photo.username}</span> : null}
    </Link> : null}
    <div className="pk-dish-in">
      <h2 className="mdcap" id="what-to-order">{share('whatToOrder')}</h2>
      {dish ? <p className={!photo && dish.length <= 24 ? 'mddish display' : 'mddish'}>{dish}</p>
        : review ? <><p className="pk-thin" lang="en">{review.summary}</p><p className="pk-by">{t('firsthandVisit', { author: review.author })}</p></>
        : <p className="pk-thin">{noNote ? t('maitredNoNote') : empty('emptyState')}</p>}
      {menuPrice ? <a className="tlink" href={menuPrice.menuUrl}>{t('menuPriceLabel', { price: menuPrice.price })}</a> : null}
      {!usual && pick ? <p className="pk-makan">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 20 px brand mark, already small. */}
        <img src="/redesign/native/makan-mark.png" alt="" width={20} height={20} />
        {t('makanPick')}
      </p> : null}
      {held ? <div className="mdrow"><span className="mdav">{crown('crown')}<i aria-hidden="true">{regular.charAt(0)}</i></span><span className="mdwho"><b>{regular}</b><span>Maître d’</span></span></div>
        : crownLine ? <div className="pk-open">{crown()}<p>{crownLine}{state.status === 'vacant' && !dish && !review && !mealCount ? <small>{t('crownFirst')}</small> : null}</p>
          <Link href={siteHref(locale, '/maitre-d')} aria-label={t('maitredHow')}>
            <svg viewBox="0 0 512 512" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M248 64C146.39 64 64 146.39 64 248s82.39 184 184 184 184-82.39 184-184S349.61 64 248 64z" /><path d="M220 220h32v116M208 340h88" /><circle cx="248" cy="156" r="26" fill="currentColor" stroke="none" /></svg>
          </Link></div> : null}
      {extras.length ? <dl>{extras.map(e => <div key={e.label}><dt>{e.label}</dt><dd>{e.body}</dd></div>)}</dl> : null}
    </div>
  </section>
}
