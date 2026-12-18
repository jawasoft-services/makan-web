import 'server-only'
import { PLATES } from '@/components/agr/plates'
import { HOME_CLIP_PHOTOS } from './clips'
import { wallDish, type WallMeal } from './dish-wall'
import review from './home-photo-review.json'

// Local photo review (analysis/photo-bank/bank.json, 16 Dec 2026). Exclude photos flagged pork or
// drink_only even if the caption is generic. These are editorial exclusions, never a public access grant.
// Plate IDs match the static crops to their originals so a renamed dish cannot repeat the same photo.
// The hero photo review also screened two newer Wong Kei photos absent from the bank.
// The two prerecorded city zooms share their own set of meals. Keep those IDs server-side.
const excluded = new Set([...review.excluded, ...review.manualExclusions, ...review.mapClipPhotos])
const plateIds: Readonly<Record<string, string>> = review.plates
const reserved = new Set([...HOME_CLIP_PHOTOS, ...Object.values(plateIds)])

// Keep the fallback plates available even during a wall outage.
export function canUsePinPhoto(id: string): boolean {
  return !reserved.has(id) && !excluded.has(id)
}

type HomeMeal = { id: string; dish: string; venue: string; plate?: string }

/** Prefer menu matches. Fill gaps with the same reviewed dishes when the live wall is short. */
export function homeMeals(wall: readonly WallMeal[]): HomeMeal[] {
  const meals: HomeMeal[] = []
  const used = new Set(HOME_CLIP_PHOTOS)
  const dishes = new Set(['harissa prawns|kendal street kitchen'])
  function add(meal: HomeMeal) {
    const { id, dish, venue } = meal
    if (!id || used.has(id) || excluded.has(id) || !venue.trim() || !wallDish({ dish, caption: '' })) return
    const key = `${dish.trim()}|${venue.trim()}`.toLowerCase()
    if (dishes.has(key)) return
    used.add(id)
    dishes.add(key)
    meals.push(meal)
  }
  for (const m of wall) {
    if (m.tagged) add({ id: m.id, dish: m.dish, venue: m.venue })
    if (meals.length === 8) return meals
  }
  for (const p of PLATES) {
    const id = plateIds[p.src]
    if (id) add({ id, dish: p.name, venue: p.venue, plate: p.src })
    if (meals.length === 8) break
  }
  return meals
}
