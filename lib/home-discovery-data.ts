import 'server-only'
import { cache } from 'react'
import { HOME_PREVIEW } from './home-preview'
import { FIXTURE_SLUG, FIXTURE_STATE, fixtureMeal } from './website-fixtures'
import { getPlaceIndex, getPlaceDirectoryStrict, type DirectoryMeal } from './place-directory'
import { getEatStandings } from './eat-standings'
import { getMaitredDirectory } from './maitred'
import { homeDiscovery } from './home-discovery'
import { getAreaPages } from './area-directory'
import { AREAS, inBox } from './area-pages'
import { cityPages } from './city-pages'
import { photoAllowed } from './dish-wall'
import { getAllReviews, getReview, getReviewForPlace } from './reviews'
import type { Destination, DiscoveryIndex } from './home-discovery-search'

// The local Kendal fixture and the published editorial visit point to the
// same restaurant, but deliberately use different restaurant identifiers.
export function discoveryReview(slug: string) {
  return HOME_PREVIEW && slug === FIXTURE_SLUG ? getReview('kendal-street-kitchen') : getReviewForPlace(slug)
}

export function discoveryPhoto(meal: DirectoryMeal, placeId: string) {
  // The third local photo is the room, not a plate.
  return photoAllowed(meal) && (!HOME_PREVIEW || (meal.id !== 'fixture-public-meal-3' && fixtureMeal(meal.id)?.placeProviderId === placeId))
}

// Only the local review lane uses the wider directory. Map coordinates,
// holder records, raw photo addresses and full meal objects stay server-side.
export const discoveryData = cache(async (locale: string) => {
  if (!HOME_PREVIEW) throw new Error('Discovery preview is disabled.')
  const [index, standings, directory, places, areas] = await Promise.all([
    getPlaceIndex(), getEatStandings(), getMaitredDirectory(), getPlaceDirectoryStrict(), getAreaPages(locale),
  ])
  const bySlug = new Map(places?.map(place => [place.slug, place]))
  const matched = new Set(standings.all.filter(row => row.matchups > 0).map(row => row.placeId))
  const cities = cityPages(index, matched, locale)
  const picks = homeDiscovery(index, standings.all, directory).map(pick => {
    const place = bySlug.get(pick.slug)
    if (!place) return pick
    const review = discoveryReview(place.slug)
    const area = AREAS.filter(a => inBox(place, a.box)).map(a => a.name)
    const locality = review?.quickFacts.find(f => f.label === 'Where')?.value
    if (locality) area.push(locality)
    const cuisine = [...new Set([...place.cuisine, ...review?.restaurant.cuisine ?? []])]
    return { ...pick, area, cuisine, meal: place.meals.find(meal => discoveryPhoto(meal, place.placeId))?.id }
  })
  const destinations: Destination[] = [
    ...areas.map(a => ({ kind: 'area' as const, label: a.name, path: '/places/area/' + a.slug })),
    ...cities.map(c => ({ kind: 'city' as const, label: c.city, path: '/places/city/' + c.slug })),
    ...getAllReviews().map(({ slug, restaurant, quickFacts }) => ({
      kind: 'guide' as const, label: restaurant.name, path: '/blog/' + slug,
      terms: [restaurant.locality, ...restaurant.cuisine, quickFacts.find(f => f.label === 'Where')?.value ?? ''],
    })),
  ]
  const search: DiscoveryIndex = {
    picks, destinations, unavailable: FIXTURE_STATE === 'unavailable' || places === null,
  }
  return { search, bySlug }
})
