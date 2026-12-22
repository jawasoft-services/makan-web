import { createHash } from 'node:crypto'
import type { ProfileMeal, PublicProfileData } from '@/lib/public-profile-data'

/**
 * "Add me" (Devon, 22 Dec 2026, option 5F) — which meals a person's page and message show: their top 3 first, then
 * their newest, each once. A row is never left with a hole, so someone with one or two meals gets one or two large
 * photos, four meals make two rows of two, and five show the first four.
 */
export function pageMeals(profile: Pick<PublicProfileData, 'top3' | 'recent'>): ProfileMeal[] {
  const meals = [...new Map([...profile.top3, ...profile.recent].map((meal) => [meal.id, meal])).values()]
  return meals.slice(0, meals.length >= 6 ? 6 : Math.min(meals.length, 4))
}

/** The message's picture: up to three meals and the mark that names this set, or null when there are none. */
export function addMePhotos(profile: Pick<PublicProfileData, 'top3' | 'recent'>): { meals: ProfileMeal[]; mark: string } | null {
  const meals = pageMeals(profile).slice(0, 3)
  if (!meals.length) return null
  const mark = createHash('sha256').update(meals.map((meal) => `${meal.id}|${meal.imageURL}`).join('\n')).digest('hex').slice(0, 10)
  return { meals, mark }
}

export const addMePhotoPath = (key: string, mark: string): string => `/api/photo/add-me/${key}/${mark}.jpg`
