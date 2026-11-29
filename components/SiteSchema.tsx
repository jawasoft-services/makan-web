import { siteGraphNodes } from "@/lib/entity-schema"
import { safeJsonLd } from "@/lib/safe-json-ld"

/** Site entity graph: connects the site, company, founder and app (shared nodes: lib/entity-schema.ts). */
export default function SiteSchema({ locale = "en" }: { locale?: string }) {
  const graph = {
    "@context": "https://schema.org",
    "@graph": siteGraphNodes(locale),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(graph) }}
    />
  )
}
