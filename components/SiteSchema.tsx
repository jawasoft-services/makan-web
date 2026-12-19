import { publicPageNode, siteGraphNodes, type PublicPage } from "@/lib/entity-schema"
import { safeJsonLd } from "@/lib/safe-json-ld"

/** Site entity graph: connects the site, company, founder and app (shared nodes: lib/entity-schema.ts). */
export default function SiteSchema({ locale = "en", page }: { locale?: string; page?: PublicPage }) {
  const graph = {
    "@context": "https://schema.org",
    "@graph": page ? [...siteGraphNodes(locale), publicPageNode(locale, page)] : siteGraphNodes(locale),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(graph) }}
    />
  )
}
