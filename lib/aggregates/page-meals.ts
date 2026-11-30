import type { AuthorVerdict } from '../profile-visibility'

/**
 * The page's meals, newest first, skipping authors who may not appear. Meals without an author id
 * (the oldest ones carry only a saved name) are listed unnamed. Returns the authors it still needs a
 * verdict for before it can fill the page; the caller judges them and asks again.
 */
export function pickPageMeals<M extends { uid: string }>(meals: readonly M[], verdicts: ReadonlyMap<string, AuthorVerdict>, max: number): { picked: (M & { handle: string })[]; unjudged: string[] } {
  const picked: (M & { handle: string })[] = []
  const unjudged = new Set<string>()
  let waiting = 0   // meals whose author still needs a verdict: they hold a slot, so the scan stops at a page's worth
  for (const meal of meals) {
    if (picked.length + waiting >= max) break
    if (!meal.uid) { picked.push({ ...meal, handle: '' }); continue }
    const verdict = verdicts.get(meal.uid)
    if (!verdict) { unjudged.add(meal.uid); waiting++; continue }
    if (verdict.appear) picked.push({ ...meal, handle: verdict.handle })
  }
  // only complete when nothing before the cut-off was waiting on a verdict
  return { picked, unjudged: [...unjudged] }
}
