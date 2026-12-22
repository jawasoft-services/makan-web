import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound, permanentRedirect } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import Footer from '@/components/Footer'
import GonePage from '@/components/share/GonePage'
import { FollowButton } from '@/components/share/ShareActions'
import styles from '@/components/share/share-pages.module.css'
import { localizePath } from '@/i18n/paths'
import { addMePhotoPath, addMePhotos, pageMeals } from '@/lib/add-me'
import { mealPhotoUrl, subjectPhotoUrl } from '@/lib/photo'
import { getPublicProfile, profileKey } from '@/lib/public-profile'
import { SHARE_V2_NOT_SERVED, profilePageServed, sharePageUrl, smartAppBanner } from '@/lib/share-page'
import { GONE_PROFILE_LINE } from '@/lib/share-page-choices'
import { createPageMetadata, SITE_URL } from '@/lib/site-metadata'

/**
 * RM20616 A12 U3 — a person's public page, /u/<handle>-<key>. Served by proxy.ts while the profile pages are on.
 * "Add me" (Devon, 22 Dec 2026, option 5F, screen 3) replaced its first design: their photo, their name, up to six of
 * their public meals and one button.
 *
 * The owner shared this link, so the page names them. No counts, no bio, no captions, no dates, no places. Never
 * indexed. An account that is closed, held, 13 to 17, being deleted or unknown gets the gone page: no name, no photo, no
 * reason. The button follows nobody: it opens Makan, or the store with this link riding along, and the friend taps
 * Follow in the app.
 */
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ locale: string; slug: string }> }
const robots = { index: false, follow: true }

const load = async (slug: string) => {
  const key = profileKey(slug)
  return key ? getPublicProfile(key) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!(await profilePageServed())) return SHARE_V2_NOT_SERVED
  const { locale, slug } = await params
  const profile = await load(slug)
  if (!profile) return { robots }
  const t = await getTranslations({ locale, namespace: 'SharePages' })
  const url = sharePageUrl(locale, `/u/${profile.slug}`)
  // Someone with no public meal yet gets the site's own card.
  const picture = addMePhotos(profile)
  const image = picture ? `${SITE_URL}${addMePhotoPath(profile.key, picture.mark)}` : undefined
  const meta = createPageMetadata({ title: t('addMeTitle'), description: '', path: `${locale === 'id' ? '/id' : ''}/u/${profile.slug}`, locale, image })
  // As drawn, the message's preview is the photos, the title and the site: no description line.
  return { ...meta, description: undefined, robots, alternates: { canonical: url }, itunes: smartAppBanner(url),
    openGraph: { ...meta.openGraph, description: undefined, type: 'profile' }, twitter: { ...meta.twitter, description: undefined } }
}

export default async function PublicProfilePage({ params }: Props) {
  if (!(await profilePageServed())) notFound()
  const { locale, slug } = await params
  setRequestLocale(locale)
  const [profile, t, places] = await Promise.all([load(slug), getTranslations({ locale, namespace: 'SharePages' }), getTranslations({ locale, namespace: 'Places' })])
  const appPage = localizePath(locale, '/app')
  // The board's gone line speaks of a meal, so a gone profile shows the title alone unless Devon chooses a line
  // (lib/share-page-choices.ts).
  if (!profile) return <GonePage title={t('unavailable')} body={GONE_PROFILE_LINE ? t(GONE_PROFILE_LINE) : undefined} getLabel={t('getApp')} appPage={appPage} />
  // A renamed handle keeps its key; send old links to the current address.
  if (slug !== profile.slug) permanentRedirect(`${locale === 'id' ? '/id' : ''}/u/${profile.slug}`)
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')
  const meals = pageMeals(profile)
  return (
    <div className={styles.shell}>
      <div className={styles.screen}>
      <main id="main-content" className={`${styles.column} ${meals.length ? '' : styles.addMeBare}`}>
        <header className={styles.addMe}>
          <div className={`${styles.avatar} ${styles.avatarAddMe}`}>
            {profile.avatar ? <Image src={subjectPhotoUrl('profile', profile.key, 192)} alt="" width={96} height={96} loading="eager" /> : initials}
          </div>
          <h1>{profile.name}</h1>
        </header>
        {/* A photo is described by where the meal was saved, in the site's existing words. Never by its caption: a caption
            is the diner's answer to "What was this?", not a description for strangers. */}
        {meals.length ? <ul className={styles.addMeMeals} data-meals={meals.length}>{meals.map((meal) => (
          <li key={meal.id}>
            <Image src={mealPhotoUrl(meal.id, meals.length < 3 ? 720 : 480)} alt={meal.locationName ? places('mealAlt', { name: meal.locationName }) : places('mealFallback')} width={480} height={480} sizes={meals.length < 3 ? '(min-width: 690px) 690px, 100vw' : '(min-width: 690px) 230px, 34vw'} loading="eager" />
          </li>
        ))}</ul> : null}
      </main>
      <div className={styles.bar}>
        <FollowButton link={sharePageUrl(locale, `/u/${profile.slug}`)} appPath={`u/${profile.slug}`} appPage={appPage} label={t('followPerson', { name: profile.name })} className={styles.cta} />
      </div>
      </div>
      <Footer />
    </div>
  )
}
