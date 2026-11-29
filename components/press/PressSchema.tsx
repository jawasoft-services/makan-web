// Server component: JSON-LD for /press. The page is about the company, so it carries the shared
// Organization and founder nodes (lib/entity-schema.ts) that every other page also uses.
import { COFOUNDERS, LAUNCH } from "@/lib/press"
import { founderNode, organizationNode, ORGANIZATION_ID } from "@/lib/entity-schema"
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
        datePublished: LAUNCH.date,
        about: organization,
        mainEntity: organization,
      },
      organizationNode(locale),
      founderNode(),
      ...COFOUNDERS.map((person) => ({
        "@type": "Person",
        name: person.name,
        jobTitle: "Co-founder",
        homeLocation: { "@type": "Place", name: person.city },
        worksFor: organization,
      })),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BASE },
          { "@type": "ListItem", position: 2, name: isIndonesian ? "Media" : "Press", item: url },
        ],
      },
    ],
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(graph) }} />
}
