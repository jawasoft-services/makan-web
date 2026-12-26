import type { Metadata, Viewport } from 'next'
import { cache, type CSSProperties } from 'react'
import Image from 'next/image'
import { notFound, permanentRedirect } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { FollowButton } from '@/components/share/ShareActions'
import { localizePath } from '@/i18n/paths'
import { mealPhotoJpegPath, mealPhotoUrl } from '@/lib/photo'
import { pageDishes, sameDish } from '@/lib/pick-photo'
import { getDirectoryPlace } from '@/lib/place-directory'
import { SHARE_V2_NOT_SERVED, getVisiblePlaceMealIds, invitedPageServed } from '@/lib/share-page'
import { SITE_URL } from '@/lib/site-metadata'
import { venueName } from '@/lib/venue-name'
import styles from './invited.module.css'

/**
 * RM21305 — the page a friend opens from "Who are you taking?" (Devon approved the plan and its words, 23 Dec 2026).
 * proxy.ts serves it at /places/<slug>?src=invite&d=<dish>; the restaurant's normal page is not touched.
 *
 * It names the dish, the place and the way there, and nobody: not the sender, not the diner whose photo it is. The dish
 * and its photo come from the place's own public meals (lib/pick-photo.ts), never from the words in the link. When none
 * of those meals shows the dish, the place stands alone, without a photo: no other dish's photo stands in.
 */
export const dynamic = 'force-dynamic'
export const viewport: Viewport = { themeColor: '#FF9932' }

type Props = { params: Promise<{ locale: string; slug: string; dish: string }> }

const load = cache(async (slug: string, dish: string) => {
  const found = await getDirectoryPlace(slug)
  if (!found) return null
  const place = { ...found, name: venueName(found.name) }
  const [dishes, visible] = await Promise.all([pageDishes(place), getVisiblePlaceMealIds(place.placeId, place.meals.map((m) => m.id))])
  return { place, dish: dishes.find((d) => visible.has(d.mealId) && sameDish(d.name, dish)) ?? null }
})

/** The segment arrives percent-encoded; proxy.ts only sends one that decodes. */
const wanted = (segment: string) => { try { return decodeURIComponent(segment) } catch { return '' } }
const invitedPath = (locale: string, slug: string, dish: string) =>
  `${localizePath(locale, `/places/${slug}`)}?src=invite&d=${encodeURIComponent(dish)}`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!(await invitedPageServed())) return SHARE_V2_NOT_SERVED
  const { locale, slug, dish: segment } = await params
  const found = await load(slug, wanted(segment))
  if (!found) return SHARE_V2_NOT_SERVED
  const { place, dish } = found
  const t = await getTranslations({ locale, namespace: 'PlaceLink' })
  const title = dish ? t('metaTitleDish', { dish: dish.name, place: place.name }) : t('metaTitlePlace', { place: place.name })
  const description = t('descDish', { place: place.name })
  const url = `${SITE_URL}${invitedPath(locale, place.slug, wanted(segment))}`
  const images = [dish ? `${SITE_URL}${mealPhotoJpegPath(dish.mealId)}` : `${SITE_URL}${locale === 'id' ? '/id' : ''}/opengraph-image`]
  return {
    title, description, robots: { index: false, follow: true },
    openGraph: { title, description, url, siteName: 'Makan', type: 'website', images: images.map((image) => ({ url: image, alt: title })) },
    twitter: { card: 'summary_large_image', title, description, images },
  }
}

export default async function InvitedPage({ params }: Props) {
  if (!(await invitedPageServed())) notFound()
  const { locale, slug, dish: segment } = await params
  setRequestLocale(locale)
  const asked = wanted(segment)
  const found = await load(slug, asked)
  if (!found) notFound()
  const { place, dish } = found
  // A renamed place keeps its hash; send old links to the current address, dish and all.
  if (place.slug !== slug) permanentRedirect(invitedPath(locale, place.slug, asked))
  const [t, places] = await Promise.all([getTranslations({ locale, namespace: 'PlaceLink' }), getTranslations({ locale, namespace: 'Places' })])
  const title = dish?.name ?? place.name
  const under = [dish ? place.name : '', place.where?.city ?? ''].filter(Boolean).join(', ')
  const directions = place.lat !== null && place.lng !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.name)}&destination_place_id=${encodeURIComponent(place.placeId)}` : null
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length))
  const size = title.length > 34 || longest > 13 ? styles.small : title.length > 18 || longest > 9 ? styles.medium : ''

  return (
    <main id="main-content" className={styles.screen}>
      <div className={styles.column}>
        {dish ? <div className={styles.table}>
          <div className={styles.plate}><Image src={mealPhotoUrl(dish.mealId, 720)} alt={t('photoAlt', { name: dish.name })} fill sizes="(min-width: 480px) 432px, 88vw" loading="eager" fetchPriority="high" /></div>
        </div> : null}
        <h1 className={`${styles.title} ${dish ? size : styles.alone}`} style={dish ? undefined : { '--fit': Math.max(7, longest, title.length / 3.5) } as CSSProperties}>{title}</h1>
        {under ? <p className={styles.under}>{under}</p> : null}
        <div className={styles.buttons}>
          <FollowButton link={`${SITE_URL}${invitedPath(locale, place.slug, asked)}`} appPath={`places/${place.slug}`} appPage={localizePath(locale, '/app')} label={t('findOrder')} className={styles.main} surface="dish-invite" />
          {directions ? <a href={directions} rel="noopener" target="_blank" className={styles.second}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20.5 3.5 3.5 10.6l7.1 2.8 2.8 7.1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
            {places('directions')}
          </a> : null}
        </div>
        <p className={styles.note}>{t('afterInstall')}</p>
      </div>
    </main>
  )
}
