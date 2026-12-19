import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/links"
import { COMPANY, FOUNDER, PRESS_EMAIL, SOCIALS } from "@/lib/press"
import { SUPPORT_EMAIL } from "@/lib/support"
import { SITE_URL } from "@/lib/site-metadata"
import english from "@/messages/en.json"
import indonesian from "@/messages/id.json"

/**
 * One description of Makan the company, its founder, the website and the app, shared by every
 * page's JSON-LD. Search engines and AI answer engines merge nodes that share an @id, so two pages
 * that describe #organization differently give them conflicting facts. Every page builds these
 * nodes from here; page-specific schema only references them by @id.
 *
 * Facts come from lib/press.ts (the press page's verified source) and lib/links.ts. Nothing here
 * may add ratings, review counts, user numbers or awards.
 */

export const ORGANIZATION_ID = `${SITE_URL}/#organization`
export const FOUNDER_ID = `${SITE_URL}/#founder`
export const WEBSITE_ID = `${SITE_URL}/#website`
export const APP_ID = `${SITE_URL}/#app`

/** Makan's own profiles elsewhere: what lets a search engine tie them to this site as one entity. */
export const ORGANIZATION_SAME_AS = [
  SOCIALS.instagram,
  SOCIALS.instagramIndonesia,
  SOCIALS.x,
  SOCIALS.tiktok,
  SOCIALS.linkedin,
] as const

const introFor = (locale: string) => (locale === "id" ? indonesian : english).Redesign.intro

export function organizationNode(locale = "en") {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "Makan",
    legalName: COMPANY.legalName,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/press/makan-app-icon-1024.png`,
      width: 1024,
      height: 1024,
    },
    foundingDate: COMPANY.foundingYear,
    description: introFor(locale),
    identifier: {
      "@type": "PropertyValue",
      propertyID: "Companies House (England and Wales)",
      value: COMPANY.registration,
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: COMPANY.city,
      addressCountry: "GB",
    },
    contactPoint: [
      { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL },
      { "@type": "ContactPoint", contactType: "press", email: PRESS_EMAIL },
    ],
    founder: { "@id": FOUNDER_ID },
    sameAs: [...ORGANIZATION_SAME_AS],
  }
}

export function founderNode() {
  return {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: FOUNDER.name,
    jobTitle: FOUNDER.role,
    worksFor: { "@id": ORGANIZATION_ID },
  }
}

export function websiteNode(locale = "en") {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: "Makan",
    description: introFor(locale),
    publisher: { "@id": ORGANIZATION_ID },
    inLanguage: ["en", "id"],
  }
}

export function appNode(locale = "en") {
  return {
    "@type": "MobileApplication",
    "@id": APP_ID,
    name: "Makan",
    description: introFor(locale),
    applicationCategory: "LifestyleApplication",
    operatingSystem: "iOS, Android",
    url: `${SITE_URL}${locale === "id" ? "/id" : ""}/app`,
    downloadUrl: [APP_STORE_URL, GOOGLE_PLAY_URL],
    installUrl: APP_STORE_URL,
    sameAs: [APP_STORE_URL, GOOGLE_PLAY_URL],
    image: `${SITE_URL}/press/makan-app-icon-1024.png`,
    author: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  }
}

export interface PublicPage {
  /** Locale-free path. The homepage uses the empty string. */
  path: string
  name: string
  description?: string
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage" | "FAQPage"
  byFounder?: boolean
  questions?: readonly { q: string; a: string }[]
  cities?: readonly { slug: string; city: string }[]
}

/** Use the page's existing title, copy and links. Never populate this from app-only content. */
export function publicPageNode(locale: string, page: PublicPage) {
  const base = SITE_URL + (locale === "id" ? "/id" : "")
  const url = base + (page.path || (locale === "id" ? "" : "/"))
  const questions = page.questions?.map(({ q, a }) => ({
    "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
  }))
  return {
    "@type": page.type ?? "WebPage",
    "@id": url, url, name: page.name, description: page.description,
    inLanguage: locale,
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORGANIZATION_ID },
    about: { "@id": APP_ID },
    ...(page.byFounder ? { author: { "@id": FOUNDER_ID } } : {}),
    ...(questions?.length && page.type === "FAQPage" ? { mainEntity: questions } : {}),
    ...(questions?.length && page.type !== "FAQPage" ? { hasPart: questions } : {}),
    ...(page.cities?.length ? {
      mainEntity: {
        "@type": "ItemList",
        itemListOrder: "https://schema.org/ItemListUnordered",
        numberOfItems: page.cities.length,
        itemListElement: page.cities.map(({ slug, city }, i) => ({
          "@type": "ListItem", position: i + 1, name: city, url: `${base}/places/city/${slug}`,
        })),
      },
    } : {}),
  }
}

/** The four shared nodes, for pages that carry the whole site graph. */
export function siteGraphNodes(locale = "en") {
  return [organizationNode(locale), founderNode(), websiteNode(locale), appNode(locale)]
}
