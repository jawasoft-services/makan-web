import { WEBSITE_FIXTURES, fixtureMeal } from '@/lib/website-fixtures'
import { redirect } from "next/navigation"
import { Metadata } from "next"
import { cache } from "react"
import { getDb } from "@/lib/firebase-admin"
import Image from "next/image"
import Footer from "@/components/Footer"
import MealStoreLink from "@/components/site/MealStoreLink"
import LinkQr from "@/components/site/LinkQr"
import styles from "@/components/standings/public-pages.module.css"
import m from "@/components/site/meal-page.module.css"
import Link from "next/link"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { getDirectoryPlaceById } from "@/lib/place-directory"
import { localizePath } from "@/i18n/paths"
import { isPublicMeal } from "@/lib/public-meal"
import { accountDeletionFencePath, chosenHandle, isVisiblePublicProfile, mayAppearOnPublicPage, venueVisibilityOn } from "@/lib/profile-visibility"
import { AGE_FIELDS, USER_FIELDS } from "@/lib/public-profile-data"
import { isSharedMealId } from "@/lib/shared-meal-data"
import { cardPhotoPath, isStoryCard, mealPhotoJpegPath, mealPhotoUrl } from "@/lib/photo"
import { venueName } from "@/lib/venue-name"

// Visibility can change after a link is shared. Check it on every request;
// React's request cache shares the one meal read between metadata and the page.
export const dynamic = "force-dynamic"

interface PageProps {
  params: Promise<{ id: string; locale: string }>
}

interface MealData {
  id: string
  mealType?: string
  caption?: string
  imageURL?: string
  shareCardUrl?: string
  locationName?: string
  userID?: string
  uid?: string
  userName?: string
  username?: string
  isPublic?: boolean | null
  placeProviderId?: string
}

const getMeal = cache(async (id: string): Promise<MealData | null> => {
  try {
    const db = WEBSITE_FIXTURES ? null : getDb()
    let meal: MealData | null
    if (WEBSITE_FIXTURES) {
      meal = fixtureMeal(id)
    } else {
      // Security audit, 30 Nov 2026: the id is checked as the v2 page checks it before any read.
      if (!db || !isSharedMealId(id)) return null
      const doc = await db.collection("meals").doc(id).get()
      if (!doc.exists) return null
      meal = { id: doc.id, ...doc.data() } as MealData
      if (typeof meal.locationName === "string") meal.locationName = venueName(meal.locationName)
    }
    if (!meal) return null
    // Match the public meal gate used by taste invites. A public flag can remain
    // on a draft, deleted or moderated record; none may reach the page or metadata.
    if (!isPublicMeal(meal)) return null
    // Security audit, 30 Nov 2026: the author is checked as the v2 meal page and the profile page check
    // them (lib/shared-meal-data.ts): a meal by an account not in good standing, under the minimum age or
    // being deleted is unavailable, and the author is named only with a public profile. A meal tagged at a
    // venue names them only with "Let venues see my profile" on, as the restaurant page does, since that page
    // links here. Never the meal's old saved name, which outlives a rename or a deletion. A meal with no owner
    // id stays, unnamed.
    let username = WEBSITE_FIXTURES ? meal.username ?? "" : ""   // the fixture lane has no accounts to check
    const uid = typeof (meal.userID || meal.uid) === "string" ? String(meal.userID || meal.uid).trim() : ""
    if (db && uid) {
      if (uid.includes("/")) return null
      const [user, age, fence, visibility] = await db.getAll(
        db.doc(`users/${uid}`), db.doc(`users/${uid}/private/age`), db.doc(accountDeletionFencePath(uid)),
        db.doc(`users/${uid}/maitredSettings/venueVisibility`),
        { fieldMask: [...USER_FIELDS, ...AGE_FIELDS, "enabled"] },
      )
      const account = { user: user.data(), age: age.data(), fenced: fence.exists }
      const year = new Date().getUTCFullYear()
      if (!mayAppearOnPublicPage(account, year)) return null
      const atVenue = typeof meal.placeProviderId === "string" && meal.placeProviderId.trim() !== ""
      if (isVisiblePublicProfile(account, year) && (!atVenue || venueVisibilityOn(visibility.data()))) username = chosenHandle(account.user).slice(0, 24)
    }
    return { ...meal, username, userName: undefined }
  } catch {
    return null
  }
})

/** The address of the meal's story card on this site, or undefined when it has none. */
const storyCard = (meal: MealData): string | undefined =>
  isStoryCard(meal.shareCardUrl, meal.imageURL, WEBSITE_FIXTURES) ? cardPhotoPath("meal", meal.id, "story") : undefined

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const meal = await getMeal(id)
  if (!meal) return {}

  const title = meal.username
    ? `@${meal.username}'s ${meal.mealType || "Meal"}`
    : `A ${meal.mealType || "Meal"} on Makan`
  const description = meal.caption || "Shared on Makan"
  // Website photo protection (Devon, 2 Dec 2026): the share card when the meal has one; otherwise the photo by meal
  // id through /api/photo (a JPEG, for link previews), never the original's Storage address. A shared link still
  // opens and previews; the page itself is kept out of search results.
  // 3 Dec 2026: the share card too is served by meal id (/api/photo/card), at its own size; its Storage address and
  // token are no longer in the page. A stored card that is not one of Makan's own files is not a card.
  const card = storyCard(meal)
  const image = card ? `https://www.makanofficial.com${card}` : meal.imageURL ? `https://www.makanofficial.com${mealPhotoJpegPath(meal.id)}` : undefined

  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: { canonical: `https://www.makanofficial.com/meal/${id}` },
    openGraph: {
      title,
      description,
      url: `https://www.makanofficial.com/meal/${id}`,
      images: image ? [card ? { url: image, width: 1080, height: 1920 } : { url: image }] : [],
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : [],
    },
  }
}

export default async function MealPage({ params }: PageProps) {
  const { id, locale } = await params
  setRequestLocale(locale)
  const meal = await getMeal(id)

  // Privacy gate is centralized in getMeal (returns null for non-public).
  if (!meal) {
    redirect("/")
  }

  const imageUrl = storyCard(meal) || (meal.imageURL ? mealPhotoUrl(meal.id, 720) : undefined)
  const title = meal.username
    ? `@${meal.username}'s ${meal.mealType || "Meal"}`
    : `A ${meal.mealType || "Meal"} on Makan`

  if (!imageUrl) redirect("/")

  // The way back into the site: the restaurant this meal was saved at. One
  // aggregate document, not the directory: this route is hit by every shared
  // meal link.
  const t = await getTranslations("Meal")
  const places = await getTranslations("Places")
  const scan = await getTranslations("Redesign")
  const place = meal.placeProviderId ? await getDirectoryPlaceById(meal.placeProviderId) : null
  // Funnel dissection (Devon, 18 Dec 2026, "Lift the pin and build those three"): every shared-meal view was on a
  // computer, where "Get Makan" can only reach the homepage QR code, which drops the meal. A computer gets a QR code
  // of this meal's own link (LinkQr, computers only), so the meal opens on the visitor's phone.
  const link = `https://www.makanofficial.com${localizePath(locale, `/meal/${meal.id}`)}`
  // RM20616 funnel audit: a phone's press carries the venue's link through the install (no venue: no carry).
  const ask = <MealStoreLink placeId={meal.placeProviderId} className={styles.primary}>{locale === 'id' ? 'Dapatkan Makan' : 'Get Makan'}</MealStoreLink>

  return (
    <div className={styles.page}>
      <main id="main-content" className={`${styles.wrap} ${styles.mealDetail}`}>
        <div className={m.media}>
          {/* Preserve the complete share card and its original aspect ratio; on a phone it is shorter (m.short), so the
              ask under it is on the first screen for a 3:4 photo or a 9:16 card (audition C, 19 Dec 2026). */}
          <figure className={`${styles.mealImage} ${m.short}`}>
            <Image src={imageUrl} alt={title} width={384} height={683} sizes="(max-width: 424px) calc(100vw - 40px), 384px" priority />
          </figure>
          {/* A phone: the ask right under the photo, on the first screen (funnel dissection, 18 Dec 2026). */}
          <div className={m.askPhone}>{ask}</div>
        </div>
        <div className={styles.mealCopy}>
          <Image className="brand-wordmark" src="/redesign/logo-orange.svg" alt="Makan" width={132} height={31} />
          <h1>{title}</h1>
          {/* A computer: this meal's QR code right under the title, then the store badges (eye check, 19 Dec 2026). */}
          <div className={m.qr}><LinkQr link={link} label={scan("scan")} /></div>
          <div className={m.askDesk}>{ask}</div>
          {meal.caption ? <p>{meal.caption}</p> : null}
          {place ? (
            <p>
              {t("savedAt")}{" "}
              <Link href={localizePath(locale ?? "en", `/places/${place.slug}`)} className={styles.mealVenue}>{place.name}</Link>
              <small>{t("openPlace", { name: place.name })}</small>
            </p>
          ) : meal.locationName ? <p>{t("savedAt")} {meal.locationName}</p> : null}
          {/* The owner's way in, the venue page's own quiet line (Places.ownerTitle with its claim or partner link). */}
          {place ? (
            <p className={m.own}>{places("ownerTitle")} {place.claimed
              ? <Link href={localizePath(locale, "/partner")}>{places("ownerCta")}</Link>
              : <Link href={localizePath(locale, `/claim/${place.slug}`)}>{places("claimCta")}</Link>}</p>
          ) : null}
          <Link href={localizePath(locale, '/standings')} className={styles.textLink}>{t('standings')}</Link>
        </div>
      </main>
      <Footer />
    </div>
  )
}
