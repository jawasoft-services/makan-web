import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ReviewArticle } from "@/components/blog/ReviewArticle"
import { ReviewSchema } from "@/components/blog/ReviewSchema"
import { getAllReviews, getReview } from "@/lib/reviews"

interface PageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return getAllReviews().map((r) => ({ slug: r.slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const review = getReview(slug)
  if (!review) return {}
  const url = `https://www.makanofficial.com/blog/${review.slug}`
  const photo = review.meals.find(meal => meal.photo)
  const images = photo?.photo ? [{ url: `https://www.makanofficial.com${photo.photo}`, alt: photo.alt }] : []
  return {
    title: review.title,
    description: review.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      title: review.title,
      description: review.metaDescription,
      url,
      siteName: "Makan",
      type: "article",
      publishedTime: review.datePublished,
      modifiedTime: review.dateModified,
      authors: [review.author.name],
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: review.title,
      description: review.metaDescription,
      images,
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
