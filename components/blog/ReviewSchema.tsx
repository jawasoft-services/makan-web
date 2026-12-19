import type { Review } from "@/lib/reviews/types"
import { safeJsonLd } from "@/lib/safe-json-ld"
import { founderNode, organizationNode, websiteNode, FOUNDER_ID, ORGANIZATION_ID, WEBSITE_ID } from "@/lib/entity-schema"

const BASE = "https://www.makanofficial.com"

export function ReviewSchema({ review }: { review: Review }) {
  const url = `${BASE}/blog/${review.slug}`
  const r = review.restaurant
  const photos = review.meals.filter((m) => m.photo).map((m) => `${BASE}${m.photo}`)
  const images = photos.length ? photos : [`${BASE}/makan-logo.png`]
  const hasFaq = review.faq.length > 0 && review.blocks.some((block) => block.kind === "faq")

  const graph = [
    {
      "@type": "WebPage",
      "@id": url,
      url,
      name: review.title,
      inLanguage: "en-GB",
      isPartOf: { "@id": WEBSITE_ID },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntity: { "@id": `${url}#article` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      ...(hasFaq ? { hasPart: { "@id": `${url}#review-faq` } } : {}),
    },
    {
      "@type": "BlogPosting",
      "@id": `${url}#article`,
      headline: review.h1,
      description: review.metaDescription,
      abstract: review.orderSummary,
      temporalCoverage: review.visitDate,
      datePublished: review.datePublished,
      dateModified: review.dateModified,
      inLanguage: "en-GB",
      url,
      mainEntityOfPage: { "@id": url },
      isPartOf: { "@id": `${BASE}/blog#blog` },
      image: images,
      author: { "@id": FOUNDER_ID },
      publisher: { "@id": ORGANIZATION_ID },
      about: { "@id": `${BASE}/places/${r.makanSlug}#restaurant` },
    },
    {
      "@type": "Restaurant",
      "@id": `${BASE}/places/${r.makanSlug}#restaurant`,
      name: r.name,
      image: images,
      servesCuisine: r.cuisine,
      priceRange: r.priceRange,
      telephone: r.telephone,
      url: r.url,
      sameAs: r.sameAs,
      address: {
        "@type": "PostalAddress",
        streetAddress: r.street,
        addressLocality: r.locality,
        addressRegion: r.region,
        postalCode: r.postalCode,
        addressCountry: r.country,
      },
      ...(r.geo
        ? { geo: { "@type": "GeoCoordinates", latitude: r.geo.lat, longitude: r.geo.lng } }
        : {}),
    },
    ...(hasFaq ? [{
      "@type": "FAQPage",
      "@id": `${url}#review-faq`,
      url: `${url}#review-faq`,
      inLanguage: "en-GB",
      isPartOf: { "@id": url },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntity: review.faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    }] : []),
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: BASE },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${BASE}/blog` },
        { "@type": "ListItem", position: 3, name: r.name, item: url },
      ],
    },
    { ...founderNode(), name: review.author.name, jobTitle: review.author.role, url: review.author.url },
    organizationNode(),
    websiteNode(),
  ]

  const jsonLd = { "@context": "https://schema.org", "@graph": graph }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
}
