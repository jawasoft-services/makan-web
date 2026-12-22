import { createHash } from 'node:crypto'
import type { ProfileMeal, PublicProfileData } from '@/lib/public-profile-data'

/**
 * "Add me" (Devon, 22 Dec 2026, option 5F) — which meals a person's page and message show: their top 3 first, then
 * their newest, each once. No row is left with a hole and no page looks empty: one to three meals are large photos, four
 * make two rows of two, five show the first four, and six or more show six.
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
