import { HOME_PREVIEW } from "@/lib/home-preview"
import styles from "@/components/journey/Journey.module.css"
import type { Metadata } from "next"
import Link from "next/link"
import StaticPicture from "@/components/StaticPicture"
import DocPage, { slugId } from "@/components/site/DocPage"
import { siteHref } from "@/components/site/routes"
import { getAllReviews } from "@/lib/reviews"
import { createPageMetadata, SITE_URL } from "@/lib/site-metadata"
import { founderNode, organizationNode, websiteNode, ORGANIZATION_ID, FOUNDER_ID, WEBSITE_ID } from "@/lib/entity-schema"
import { safeJsonLd } from "@/lib/safe-json-ld"
import FunnelClose from '@/components/site/FunnelClose'

const BLOG_TITLE = "The Makan blog — first-hand London restaurant reviews"
const BLOG_DESCRIPTION = "First-hand restaurant reviews from the founder of Makan — what we ate, what it cost, and what to order."

export const metadata: Metadata = createPageMetadata({
  title: BLOG_TITLE,
  description: BLOG_DESCRIPTION,
  path: "/blog",
})

const STORY = "It started with a shared story."
const NEXT = "Start with your next meal."

/** The blog as a schema.org Blog that lists its posts, published by the shared Makan organization. */
function blogSchema(reviews: ReturnType<typeof getAllReviews>) {
  const url = `${SITE_URL}/blog`
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": url,
        url,
        name: BLOG_TITLE,
        inLanguage: "en-GB",
        isPartOf: { "@id": WEBSITE_ID },
        publisher: { "@id": ORGANIZATION_ID },
        mainEntity: { "@id": `${url}#blog` },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "Blog",
        "@id": `${url}#blog`,
        url,
        name: BLOG_TITLE,
        description: BLOG_DESCRIPTION,
        inLanguage: "en-GB",
        isPartOf: { "@id": WEBSITE_ID },
        publisher: { "@id": ORGANIZATION_ID },
        blogPost: reviews.map((review) => ({
          "@type": "BlogPosting",
          "@id": `${url}/${review.slug}#article`,
          url: `${url}/${review.slug}`,
          headline: review.h1,
          datePublished: review.datePublished,
          dateModified: review.dateModified,
          author: { "@id": FOUNDER_ID },
          publisher: { "@id": ORGANIZATION_ID },
          isPartOf: { "@id": `${url}#blog` },
          about: { "@id": `${SITE_URL}/places/${review.restaurant.makanSlug}#restaurant` },
        })),
      },
      organizationNode(),
      founderNode(),
      websiteNode(),
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: url },
        ],
      },
    ],
  }
}

/** RM20773: the approved prototype's blog index (strategy/website-direction-2026-11-25/site/blog.html). English only, as before. */
export default async function BlogIndexPage({ searchParams }: { searchParams: Promise<{ topic?: string | string[] }> }) {
  const reviews = getAllReviews()
  if (HOME_PREVIEW) {
    const { default: Journal } = await import('@/components/journey/Journal')
    const { topic } = await searchParams
    return <main id="main-content" data-flow="" className={styles.page} lang="en">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(blogSchema(reviews)) }} />
      <Journal topic={typeof topic === 'string' ? topic : undefined} />
    </main>
  }
  const toc = [...reviews.map(review => ({ id: review.slug, label: review.restaurant.name })), { id: slugId(STORY), label: STORY }, { id: slugId(NEXT), label: NEXT }]
  return (
    <main id="main-content" className="sx" lang="en">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(blogSchema(reviews)) }} />
      <DocPage feature title="Stories from the table." lede="What we ate, what it cost, and what’s worth ordering." toc={toc}>
        {reviews.map((review) => {
          const photo = review.meals.find(meal => meal.photo)
          return <article className="post" key={review.slug}>
            <p className="post-meta">{review.restaurant.locality} · <time dateTime={review.datePublished}>{new Date(review.datePublished).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</time></p>
            <h2 id={review.slug}><Link href={`/blog/${review.slug}`}>{review.restaurant.name}</Link></h2>
            {photo?.photo ? <Link className="post-ph" href={`/blog/${review.slug}`} tabIndex={-1} aria-hidden data-stop="">
              <StaticPicture className="ph" basePath={photo.photo.replace('/blog/', '/static-images/v1/blog/').replace(/\.[^.]+$/, '')} widths={[480, 900, 1400]} alt="" width={2048} height={2048} sizes="(min-width: 821px) 560px, 90vw" loading="lazy" />
            </Link> : null}
            <p>{review.dek}</p>
            <Link className="tlink" href={`/blog/${review.slug}`}>Read the story</Link>
            {review.slug === 'kendal-street-kitchen' ? <p className="small">@ridorichard</p> : null}
          </article>
        })}
        <article className="post post-cta">
          <p className="post-meta">From Makan’s founder</p>
          <h2 id={slugId(STORY)}>{STORY}</h2>
          <Link className="btn line" href={siteHref('en', '/story')}>Our story</Link>
        </article>
        <article className="post post-cta">
          <h2 id={slugId(NEXT)}>{NEXT}</h2>
          <Link className="btn or" href={siteHref('en', '/app')}>Get Makan</Link>
        </article>
      </DocPage>
      <FunnelClose locale="en" surface="review" />
    </main>
  )
}
