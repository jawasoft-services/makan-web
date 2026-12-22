import { getAllReviews } from "@/lib/reviews"
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/links"
import { BOILERPLATE_SHORT, COFOUNDERS, COMPANY, FOUNDER, LAUNCH, PRESS_EMAIL, PRESS_FACTS } from "@/lib/press"
import { SUPPORT_EMAIL } from "@/lib/support"
import { pressCopy } from "@/components/press/press-copy"
import english from '@/messages/en.json'
import { beliAlternative, letterboxdForFood, zomatoIndonesia } from '@/components/switch/switch-copy'

export const dynamic = "force-static"

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)

// Serves /llms.txt — a curated, machine-legible index for AI crawlers.
// Every fact is the approved /press wording (components/press/press-copy.ts) filled from lib/press.ts,
// so this file never says more than the press page. Reviews come from the registry, so new posts
// appear without edits. No usage numbers, ratings or version numbers: those go stale here.
export function GET() {
  const base = "https://www.makanofficial.com"
  const reviews = getAllReviews()
  const press = pressCopy.en
  const facts = press.facts
  const values = {
    launched: LAUNCH.display,
    androidLaunched: LAUNCH.androidDisplay,
    ios: PRESS_FACTS.iosMinimum,
    android: PRESS_FACTS.androidMinimum,
    legalName: COMPANY.legalName,
    registration: COMPANY.registration,
  }

  const lines = [
    "# Makan",
    "",
    `> ${english.Redesign.intro}`,
    "",
    BOILERPLATE_SHORT,
    "",
    fill(press.short, values),
    "",
    "## Key facts",
    `- ${facts.price}: ${facts.priceValue}`,
    `- ${facts.platform}: ${fill(facts.platformValue, values)}`,
    `- ${facts.languages}: ${facts.languagesValue}`,
    `- ${facts.launched}: ${fill(facts.launchedValue, values)}`,
    `- ${facts.company}: ${fill(facts.companyValue, values)}, ${COMPANY.city}`,
    `- ${press.founderRole}: ${FOUNDER.name}`,
    `- ${press.coFounderRole}${COFOUNDERS.length > 1 ? "s" : ""}: ${COFOUNDERS.map((person) => `${person.name} (${person.city})`).join(", ")}`,
    `- ${press.contactLabel}: ${PRESS_EMAIL}`,
    `- Support: ${SUPPORT_EMAIL}`,
    "",
    "## How it works",
    ...press.long.map((paragraph) => `- ${paragraph}`),
    "",
    "## Get Makan",
    `- [App Store](${APP_STORE_URL}): iPhone.`,
    `- [${facts.googlePlay}](${GOOGLE_PLAY_URL}): Android.`,
    "",
    "## Restaurant reviews",
    `- [All first-hand visits](${base}/blog)`,
    ...reviews.map((r) => `- [${r.restaurant.name} review](${base}/blog/${r.slug}): ${r.metaDescription}`),
    "",
    "## Restaurants on Makan",
    `- [What to order at each restaurant on Makan](${base}/maitre-d): ${english.MaitredPage.picksDescription}`,
    `- [Explore restaurants](${base}/places): Find the places behind meals shared on Makan.`,
    `- [Eat or Yeet standings](${base}/standings): Restaurants ranked by Eat rate: how often diners who ate there pick them.`,
    `- [Restaurant, city and neighbourhood URLs](${base}/sitemap.xml)`,
    "",
    "## About",
    `- [Makan](${base}/)`,
    `- [The Makan story](${base}/story): ${BOILERPLATE_SHORT}`,
    `- [Press](${base}/press): Facts, founder bios, quotes and downloads for writing about Makan.`,
    `- [Manifesto](${base}/manifesto): Why Makan exists.`,
    `- [For restaurants](${base}/partner): ${english.Redesign.restaurantbody}`,
    `- [For Bali restaurants](${base}/partner/bali)`,
    "",
    "## Replacing another app",
    `- [${beliAlternative.title}](${base}/beli-alternative): ${beliAlternative.lede}`,
    `- [${letterboxdForFood.title}](${base}/letterboxd-for-food): ${letterboxdForFood.lede}`,
    `- [${zomatoIndonesia.en.title}](${base}/zomato-indonesia): ${zomatoIndonesia.en.lede}`,
    "",
    "## Bahasa Indonesia",
    `- [Makan](${base}/id)`,
    `- [Maître d’](${base}/id/maitre-d)`,
    `- [Restoran di Makan](${base}/id/places)`,
    `- [Eat or Yeet](${base}/id/standings)`,
    `- [Media](${base}/id/press)`,
    `- [Untuk restoran](${base}/id/partner)`,
    `- [Cerita Makan](${base}/id/story)`,
    `- [Manifesto](${base}/id/manifesto)`,
    `- [${zomatoIndonesia.id.title}](${base}/id/zomato-indonesia)`,
    `- [Bantuan](${base}/id/support)`,
    `- [Kontak](${base}/id/contact)`,
    `- [Kebijakan privasi](${base}/id/privacy-policy)`,
    `- [Penghapusan akun](${base}/id/account-deletion)`,
    `- [Penghapusan data](${base}/id/data-deletion)`,
    "",
    "## Support",
    `- [Support](${base}/support): Contact Makan support, delete your account, report a meal, or make a privacy request.`,
    `- [Contact](${base}/contact)`,
    `- [Privacy policy](${base}/privacy-policy)`,
    `- [Terms of use](${base}/tos)`,
    `- [Account deletion instructions](${base}/account-deletion)`,
    `- [Data deletion instructions](${base}/data-deletion)`,
    "",
  ]

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}
