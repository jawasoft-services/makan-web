// Server component: emits one JSON-LD @graph so AI/search treat /story as the
// canonical entity record for Makan. Mirrors components/blog/ReviewSchema.tsx.
import { BOILERPLATE_LONG, LAUNCH } from "@/lib/press"
import { founderNode, organizationNode, ORGANIZATION_ID } from "@/lib/entity-schema"
import { safeJsonLd } from "@/lib/safe-json-ld"

const BASE = "https://www.makanofficial.com"

export default function StorySchema({ locale = "en" }: { locale?: string }) {
  const isIndonesian = locale === "id"
  const storyUrl = `${BASE}${isIndonesian ? "/id" : ""}/story`
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(locale),
      founderNode(),
      {
        "@type": "AboutPage",
        "@id": `${storyUrl}#webpage`,
        url: storyUrl,
        name: isIndonesian ? "Cerita Makan" : "The Makan story",
        description: isIndonesian
          ? "Cerita tentang bagaimana shared story saat COVID tumbuh menjadi Makan, aplikasi yang membantu kamu memutuskan mau pesan apa."
          : BOILERPLATE_LONG,
        inLanguage: locale,
        datePublished: LAUNCH.date,
        mainEntity: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BASE },
          {
            "@type": "ListItem",
            position: 2,
            name: isIndonesian ? "Cerita Makan" : "Story",
            item: storyUrl,
          },
        ],
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(graph) }}
    />
  )
}
