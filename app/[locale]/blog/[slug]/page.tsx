import { HOME_PREVIEW } from "@/lib/home-preview"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ReviewArticle } from "@/components/blog/ReviewArticle"
import { ReviewSchema } from "@/components/blog/ReviewSchema"
import { getAllReviews, getReview } from "@/lib/reviews"
import { createPageMetadata, SITE_URL } from "@/lib/site-metadata"

interface PageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return getAllReviews().map((r) => ({ slug: r.slug }))
}

// Polish pass (13 Dec 2026): posts use the shared metadata helper, so a post with a photo shares that photo and one
// without falls back to the home card instead of a bare link (it sent `images: []`). Posts are English only
// (/id/blog/* redirects to English), so no Bahasa alternate is named.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const review = getReview(slug)
  if (!review) return {}
  const meal = review.meals.find(item => item.photo)
  const photo = meal?.photo
  const image = photo ? `${SITE_URL}${photo}` : undefined
  const metadata = createPageMetadata({
    title: review.title,
    description: review.metaDescription,
    path: `/blog/${review.slug}`,
    type: "article",
    image,
  })
  // the photo keeps its own alt text on both cards (the helper's default names the page title and states the 1200 x 630
  // home card's size, which a post photo is not)
  const images = image ? [{ url: image, alt: meal?.alt || review.title }] : undefined
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: review.datePublished,
      modifiedTime: review.dateModified,
      authors: [review.author.name],
      ...(images ? { images } : {}),
    },
    twitter: { ...metadata.twitter, ...(images ? { images } : {}) },
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params
  const review = getReview(slug)
  if (!review) notFound()
  // Posts are English-only (lang="en"), so the city link reuses the English CityPage.link string.
  const t = await getTranslations({ locale: "en", namespace: "CityPage" })
  const cityLinkLabel = review.restaurant.citySlug ? t("link", { city: review.restaurant.locality }) : undefined

  let venuePath: string | undefined
  let city = cityLinkLabel
  if (HOME_PREVIEW) {
    const { discoveryData } = await import('@/lib/home-discovery-data')
    const {search} = await discoveryData('en')
    const venue = search.picks.find(place => place.name === review.restaurant.name)
    venuePath = venue ? '/places/' + venue.slug : '/places'
    if (!search.destinations.some(item => item.path === '/places/city/' + review.restaurant.citySlug)) city = undefined
  }
  return (
    // RM20773: posts keep their layout and take the site's typography (Fraunces headings) from sx-type.
    <div className="min-h-svh bg-brand-cream sx-type">
      <ReviewSchema review={review} />
      <ReviewArticle review={review} cityLinkLabel={city} venuePath={venuePath} />
    </div>
  )
}
