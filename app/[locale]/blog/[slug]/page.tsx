import { join } from "node:path"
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

/** A post photo's own pixel size, so the preview card declares what it really is (the shared card is 1200 x 630). */
async function photoSize(path: string): Promise<{ width: number; height: number } | null> {
  try {
    const sharp = (await import("sharp")).default
    const { width, height } = await sharp(join(process.cwd(), "public", path)).metadata()
    return width && height ? { width, height } : null
  } catch {
    return null
  }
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
  const size = photo ? await photoSize(photo) : null
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: review.datePublished,
      modifiedTime: review.dateModified,
      authors: [review.author.name],
      ...(image ? { images: [{ url: image, ...(size ?? {}), alt: meal?.alt || review.title }] } : {}),
    },
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params
  const review = getReview(slug)
  if (!review) notFound()
  // Posts are English-only (lang="en"), so the city link reuses the English CityPage.link string.
  const t = await getTranslations({ locale: "en", namespace: "CityPage" })
  const cityLinkLabel = review.restaurant.citySlug ? t("link", { city: review.restaurant.locality }) : undefined

  return (
    // RM20773: posts keep their layout and take the site's typography (Fraunces headings) from sx-type.
    <div className="min-h-screen bg-brand-cream sx-type">
      <ReviewSchema review={review} />
      <ReviewArticle review={review} cityLinkLabel={cityLinkLabel} />
    </div>
  )
}
