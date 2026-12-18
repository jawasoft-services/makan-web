import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { getClaimJoinInvite, getClaimVenue, type ClaimVenue } from "@/lib/claim-link"
import { CLAIM_FIND_TOKEN, claimAppLink, claimCarryLink, claimJoin } from "@/lib/claim-join"
import { placeCarryLink } from "@/lib/store-carry"
import ScanQr, { qrSvg } from "@/components/site/ScanQr"
import { getPlacePhoto } from "@/lib/place-photo"
import { getDirectoryPlaceById } from "@/lib/place-directory"
import PlaceMealGrid from "@/components/places/PlaceMealGrid"
import { localizePath } from "@/i18n/paths"
import GetAppLink from "./GetAppLink"
import Footer from "@/components/Footer"
import styles from "@/components/standings/public-pages.module.css"
import titleStyles from "@/components/site/handoff-title.module.css"

/*
 * RM20363 — where a claim link or QR lands when the Makan app isn't installed
 * (E2). With the app installed, iOS opens /claim/<token> in the app instead
 * (apple-app-site-association). The link only picks the venue; claiming and
 * every check happen in the app.
 *
 * RM20616 venue onboarding D, website part W:
 * - "Get the Makan app" carries the claim link, with any join, through the install (GetAppLink).
 * - /claim/find (the one-pager QR) on a phone without Makan goes to the partner page's Find.
 * - A join link (?join=o_… or ?join=h_…) whose invite is open shows the app's join title, and
 *   "I already have Makan" opens the join in the app.
 */
export const revalidate = 300
export const dynamicParams = true

interface Props {
  params: Promise<{ locale: string; token: string }>
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}

const primary = styles.primary
const secondary = styles.secondary
const textLink = styles.textLink

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, token } = await params
  const venue = await getClaimVenue(token)
  const t = await getTranslations({ locale, namespace: "Claim" })
  return {
    title: venue ? (venue.claimed ? t("claimedTitle", { name: venue.name }) : t("metaTitle", { name: venue.name })) : t("metaTitleUnknown"),
    // Utility pages for owners: keep them out of search.
    robots: { index: false, follow: false },
  }
}

function disputeHref(venue: ClaimVenue, subject: string, body: string) {
  return `mailto:support@makanofficial.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${body}\n\nPlace ID: ${venue.placeId}`)}`
}

export default async function ClaimPage({ params, searchParams }: Props) {
  const { locale, token } = await params
  // The one-pager QR opens Find in the app; without the app, the partner page's Find does the same job.
  if (token === CLAIM_FIND_TOKEN) redirect(localizePath(locale, "/partner#find"))
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: "Claim" })
  const scan = await getTranslations({ locale, namespace: "Redesign" })
  const venue = await getClaimVenue(token)
  // The join is a bearer token: it only rides in the carried link and the app's link below, never in analytics.
  const join = claimJoin((await searchParams)?.join)
  const invite = venue && join ? await getClaimJoinInvite(venue, join) : null
  // A prepared link opens the claim in the app. A venue nobody prepared carries its place link instead, whose app page
  // has "Own this place? Claim it" (Devon, 18 Dec 2026, "Build 1, 2 and 4"), so the owner need not search for it again.
  const carry = venue ? venue.appLink ? claimCarryLink(venue.token, join) : placeCarryLink(venue.placeId) : undefined
  // A computer's QR code of this page's own link, for every venue that can still be claimed or joined.
  const qr = venue && (!venue.claimed || invite) ? await qrSvg(claimCarryLink(venue.token, join)) : null
  const [photo, place] = venue ? await Promise.all([getPlacePhoto(venue.placeId), getDirectoryPlaceById(venue.placeId)]) : [null, null]
  // The restaurant page's meal photos (six at most, then "+N" opening the app), so an owner sees what diners ate there.
  const mealsAt = place?.meals.length ? (await getTranslations({ locale, namespace: "Places" }))("mealsAt", { name: venue?.name ?? place.name }) : ""

  return (
    <div className={styles.page}>
      {/* The site header (with the Makan wordmark) sits above; pt-24 clears it. */}
      <main id="main-content" className={styles.handoff}>
        <Image src="/redesign/maitred-crown.svg" alt="" width={150} height={140} className={`${styles.handoffArt} ${titleStyles.art}`} />
        {venue ? (
          <>
            <h1 className={`text-brand-ink ${titleStyles.title} ${titleStyles.compact}`}>
              {invite
                // The app's join title (munchies-rn team.addedYouTitle); with no inviter name, the place alone, as in the app.
                ? invite.inviterFirstName ? t("joinTitle", { name: invite.inviterFirstName, place: venue.name }) : venue.name
                : venue.claimed ? t("claimedTitle", { name: venue.name }) : t("title", { name: venue.name })}
            </h1>
            {invite ? null : (
              <p className="mt-2 text-[1.0625rem] leading-relaxed text-brand-muted">
                {venue.claimed ? t("claimedBody") : t("body")}
              </p>
            )}

            {/* A computer: a QR code of this claim link, to open it on the owner's phone, above the app button, whose /app
                page cannot carry the claim (Devon, 18 Dec 2026, "Build 1, 2 and 4"; eye check). */}
            {qr ? <ScanQr svg={qr} label={scan("scan")} /> : null}
            {/* Funnel (Devon, 18 Dec 2026, eye check): the owner's next step right under the title. */}
            <div className={styles.handoffActions}>
              {venue.claimed && !invite ? (
                <>
                  <a href={disputeHref(venue, t("disputeSubject", { name: venue.name }), t("disputeBody"))} className={primary}>{t("tellUs")}</a>
                  <GetAppLink className={textLink} link={carry}>{t("getApp")}</GetAppLink>
                </>
              ) : (
                <>
                  <GetAppLink className={primary} link={carry}>{t("getApp")}</GetAppLink>
                  {/* A universal link tapped on its own website stays in the browser, so this uses the app's scheme. */}
                  {venue.appLink ? <a href={claimAppLink(venue.token, join)} className={secondary}>{t("haveApp")}</a> : null}
                </>
              )}
            </div>
            <section aria-label={venue.name} className={styles.handoffVenue}>
              {photo ? (
                <div className="relative h-28 w-full">
                  <Image src={photo.uri} alt={venue.name} fill sizes="(max-width: 448px) 100vw, 448px" className="object-cover" />
                  {/* Google requires the photographer's credit beside a Places photo. */}
                  <p className="absolute bottom-2 right-3 rounded-full bg-brand-ink/60 px-2.5 py-1 text-[0.68rem] text-white/90">
                    {photo.authorUri ? (
                      <a href={photo.authorUri} rel="noopener" target="_blank" className="font-semibold">{t("photoCredit", { author: photo.author || "Google Maps" })}</a>
                    ) : t("photoCredit", { author: photo.author || "Google Maps" })}
                  </p>
                </div>
              ) : null}
              <div className="p-4">
                <p className="text-[1.0625rem] font-bold leading-snug text-brand-ink">{venue.name}</p>
                {venue.area ? <p className="mt-1 text-[0.9375rem] text-brand-muted">{venue.area}</p> : null}
                <p className="mt-1 text-[0.9375rem] text-brand-muted">{t("meals", { count: venue.mealCount })}</p>
              </div>
            </section>



            {venue.claimed || invite ? null : <p className="mt-5 text-[0.9375rem] leading-relaxed text-brand-muted">{t(venue.appLink ? "howItWorks" : "howItWorksFind")}</p>}

            {/* Funnel (Devon, 18 Dec 2026, eye check): the owner's next step sits above the photos, on the first phone screen. */}
            {place?.meals.length ? (
              <section aria-label={mealsAt} className={`sx ${styles.handoffMeals} ${titleStyles.after}`}>
                <PlaceMealGrid locale={locale} placeName={venue.name} meals={place.meals} publicMealCount={Math.max(venue.mealCount, place.meals.length)} carry={carry} />
              </section>
            ) : null}
          </>
        ) : (
          <>
            <h1 className={`text-brand-ink ${titleStyles.title} ${titleStyles.compact}`}>{t("notFoundTitle")}</h1>
            <p className="mt-2 text-[1.0625rem] leading-relaxed text-brand-muted">{t("notFoundBody")}</p>
            <div className={styles.handoffActions}>
              <Link href={localizePath(locale, "/partner")} className={primary}>{t("tellUsAboutPlace")}</Link>
              <GetAppLink className={textLink}>{t("getApp")}</GetAppLink>
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  )
}
