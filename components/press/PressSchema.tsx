// Server component: JSON-LD for /press. The page is about the company, so it carries the shared
// Organization and founder nodes (lib/entity-schema.ts) that every other page also uses.
import { COFOUNDERS } from "@/lib/press"
import { siteGraphNodes, APP_ID, ORGANIZATION_ID, WEBSITE_ID } from "@/lib/entity-schema"
import { safeJsonLd } from "@/lib/safe-json-ld"
import { pressCopy } from "./press-copy"

const BASE = "https://www.makanofficial.com"

export default function PressSchema({ locale = "en" }: { locale?: string }) {
  const isIndonesian = locale === "id"
  const copy = pressCopy[isIndonesian ? "id" : "en"]
  const url = `${BASE}${isIndonesian ? "/id" : ""}/press`
  const organization = { "@id": ORGANIZATION_ID }
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: isIndonesian ? "Media — Makan" : "Press — Makan",
        description: copy.intro,
        inLanguage: locale,
        isPartOf: { "@id": WEBSITE_ID },
        publisher: organization,
        breadcrumb: { "@id": `${url}#breadcrumb` },
        mentions: { "@id": APP_ID },
        about: organization,
        mainEntity: organization,
      },
      ...siteGraphNodes(locale),
      ...COFOUNDERS.map((person) => ({
        "@type": "Person",
        name: person.name,
        jobTitle: copy.coFounderRole,
        homeLocation: { "@type": "Place", name: person.city },
        worksFor: organization,
      })),
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: isIndonesian ? "Beranda" : "Home", item: isIndonesian ? `${BASE}/id` : BASE },
          { "@type": "ListItem", position: 2, name: isIndonesian ? "Media" : "Press", item: url },
        ],
      },
    ],
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(graph) }} />
}
