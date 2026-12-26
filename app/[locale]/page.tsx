import type { Metadata } from "next"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { HOME_PREVIEW } from "@/lib/home-preview"
import SimpleHome from "@/components/home/SimpleHome"
import InstallPopup from "@/components/home/InstallPopup"
import { getDishWall } from "@/lib/dish-wall-data"
import Hero from "@/components/Hero"
import MemoryThesis from "@/components/MemoryThesis"
import HowItWorks from "@/components/HowItWorks"
import EatOrYeet from "@/components/EatOrYeet"
import ForYou from "@/components/ForYou"
import AppShowcase from "@/components/AppShowcase"
import LatestOnMakan from "@/components/LatestOnMakan"
import WhyMakan from "@/components/WhyMakan"
import FAQ from "@/components/FAQ"
import FaqSchema from "@/components/FaqSchema"
import FinalCTA from "@/components/FinalCTA"
import Footer from "@/components/Footer"
import SiteSchema from "@/components/SiteSchema"
import HomepageAnalytics from "@/components/HomepageAnalytics"
import HashScroll from "@/components/HashScroll"
import { getFaqs } from "@/lib/faq"
import { getMealCount, getRecentPublicMeals } from "@/lib/makan-stats"
import { createPageMetadata } from "@/lib/site-metadata"

// Deploy-time gate: DecisionHome ships on the real route only once this is
// set. Off, `/` keeps the legacy composition below and its own metadata.
import { DECISION_HOME } from "@/lib/decision-home"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: DECISION_HOME ? "Decision.Metadata" : "Metadata.home" })
  const meta = createPageMetadata({
    title: t("title"),
    description: t("description"),
    path: locale === "id" ? "/id" : "/",
    locale,
  })
  // Search results name the app, for people looking for "makan app"; a shared link keeps the headline (Devon, 24 Dec 2026).
  return DECISION_HOME ? { ...meta, title: t("searchTitle") } : meta
}

// Cached for 60 s, then rebuilt in the background; next.config.ts `expireTime` (300 s) is the hard
// cap, after which the next visitor waits for a fresh render. Devon approved pages showing changes a
// few minutes late (11 Dec 2026) for speed on phones. The home's one data read is the daily-cached
// dish wall (lib/dish-wall-data), so a render costs no Firestore read beyond that cache's refresh. (The
// saved-meals grid was cut on 14 Dec 2026, then brought back the same day with the show-not-tell boards.)
// The 3D home (components/agr/AgrHome) now renders only on /dev-preview.
export const revalidate = 60

// The homepage answers the five questions a new visitor brings with them:
// is this for me → can it help → how → what do I get → why Makan.
export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  if (HOME_PREVIEW) {
    const { default: RegularHome } = await import("@/components/home/regular/RegularHome")
    return (
      <>
        <SiteSchema locale={locale} />
        <HomepageAnalytics />
        <HashScroll />
        <RegularHome locale={locale} />
      </>
    )
  }
  const meta = await getTranslations({ locale, namespace: DECISION_HOME ? "Decision.Metadata" : "Metadata.home" })
  const page = { path: "", name: meta(DECISION_HOME ? "searchTitle" : "title"), description: meta("description") }
  if (DECISION_HOME) {
    const popup = await getTranslations({ locale, namespace: "Agr.popup" })
    return (
      <>
        {/* Indonesian only: Devon approved the Indonesian words (26 Dec 2026). */}
        {locale === "id" && <InstallPopup line={popup("line")} download={popup("download")} close={popup("close")} />}
        <SiteSchema locale={locale} page={page} />
        <HomepageAnalytics />
        <HashScroll />
        <SimpleHome locale={locale} wall={await getDishWall().then((w) => (w ? [...w.previews, ...w.wall] : []))} />
      </>
    )
  }
  const faqs = getFaqs(locale)
  // Fetch each live homepage data source once, then share it between proof and
  // conversion sections. Firestore failures still fall back independently.
  const [mealCount, liveMeals] = await Promise.all([
    getMealCount(),
    getRecentPublicMeals(),
  ])

  return (
    <main id="main-content">
      <SiteSchema locale={locale} page={page} />
      <HomepageAnalytics />
      <HashScroll />
      <Hero />
      <MemoryThesis />
      <HowItWorks />
      <EatOrYeet />
      <ForYou />
      <AppShowcase />
      <LatestOnMakan liveMeals={liveMeals} />
      <WhyMakan mealCount={mealCount} />
      <FaqSchema items={faqs} />
      <FAQ items={faqs} />
      <FinalCTA mealCount={mealCount} />
      <Footer />
    </main>
  )
}
