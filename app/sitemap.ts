import type { MetadataRoute } from "next"
import { getAllReviews } from "@/lib/reviews"
import { getEatStandings } from "@/lib/eat-standings"
import { getPlaceIndex } from "@/lib/place-directory"
import { searchablePlaces } from "@/lib/searchable-places"
import { cityPages } from "@/lib/city-pages"
import { getAreaPages } from "@/lib/area-directory"

// Public picks change between builds. The sitemap contains URLs only.
export const revalidate = 300

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://www.makanofficial.com"
  const [standings, places, areas] = await Promise.all([getEatStandings(), getPlaceIndex(), getAreaPages()])
  const matchupIds = new Set(standings.all.filter((r) => r.matchups > 0).map((r) => r.placeId))
  const listed = await searchablePlaces(places, matchupIds)
  const reviews = getAllReviews()
  const blogLastMod = reviews.length ? new Date(Math.max(...reviews.map(review => new Date(review.dateModified).getTime()))) : undefined

  // Standings pages change when the standings are recomputed; that time is real, so it is their lastmod.
  const standingsLastMod = standings.computedAt ? new Date(standings.computedAt) : undefined

  const localized = (
    path: string,
    changeFrequency: "weekly" | "monthly" | "yearly",
    priority: number,
    lastModified?: Date,
  ) => {
    const enUrl = `${base}${path}`
    const idUrl = `${base}/id${path}`
    const alternates = {
      languages: {
        en: enUrl,
        id: idUrl,
        "x-default": enUrl,
      },
    }
    // Unknown modification dates stay absent instead of becoming the build time.
    return [
      { url: enUrl, lastModified, changeFrequency, priority, alternates },
      { url: idUrl, lastModified, changeFrequency, priority, alternates },
    ]
  }

  return [
    ...localized("", "weekly", 1),
    { url: `${base}/blog`, lastModified: blogLastMod, changeFrequency: "weekly", priority: 0.8 },
    ...reviews.map((r) => ({
      url: `${base}/blog/${r.slug}`,
      lastModified: new Date(r.dateModified),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...localized("/press", "monthly", 0.6),
    ...localized("/partner", "monthly", 0.8),
    // English only (Bali owners who read English); its Bahasa counterpart is /id/partner.
    { url: `${base}/partner/bali`, changeFrequency: "monthly", priority: 0.7, alternates: { languages: { en: `${base}/partner/bali`, id: `${base}/id/partner` } } },
    ...localized("/places", "weekly", 0.8),
    ...localized("/standings", "weekly", 0.8, standingsLastMod),
    ...standings.cities.flatMap((c) => localized(`/standings/${c.slug}`, "weekly", 0.7, standingsLastMod)),
    ...listed.flatMap((p) => localized(`/places/${p.slug}`, "weekly", 0.6)),
    // City landing pages: the same index, the same floor as the pages themselves (lib/city-pages.ts).
    ...cityPages(places, matchupIds).flatMap((c) => localized(`/places/city/${c.slug}`, "weekly", 0.7)),
    // Area landing pages: only the areas over the floor (lib/area-pages.ts), from the same caches.
    ...areas.flatMap((a) => localized(`/places/area/${a.slug}`, "weekly", 0.7)),
    ...localized("/contact", "monthly", 0.8),
    ...localized("/support", "monthly", 0.7),
    // Public help articles, with the same canonical paths as their Support links.
    ...localized("/account-deletion", "yearly", 0.3),
    ...localized("/data-deletion", "yearly", 0.3),
    ...localized("/manifesto", "monthly", 0.6),
    ...localized("/story", "monthly", 0.6),
    ...localized("/maitre-d", "weekly", 0.7),
    // Pages for people replacing another app (components/switch). The first two are English only.
    { url: `${base}/beli-alternative`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/letterboxd-for-food`, changeFrequency: "monthly", priority: 0.7 },
    ...localized("/zomato-indonesia", "monthly", 0.7),
    ...localized("/privacy-policy", "yearly", 0.3),
    { url: `${base}/tos`, changeFrequency: "yearly", priority: 0.3 },
  ]
}
