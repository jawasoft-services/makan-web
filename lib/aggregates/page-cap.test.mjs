import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

import { pickPageMeals } from './page-meals.ts'
import { PLACE_PAGE_MEALS, pagePlace, withPageMeals } from './types.ts'

// Website photo protection (Devon, 2 Dec 2026): a restaurant page shows six meal photos, the hero and five more.
// The cap is in the data: the aggregate keeps six, the reader cuts an older aggregate to six, and what a page is
// handed has no file address on any meal.

const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2F'
const stored = (n) => ({
  placeId: 'ChIJknownplace01', slug: 'warung-bu-sri-abc123', hash: 'abc123', name: 'Warung Bu Sri', where: null, address: '', lat: null, lng: null,
  cuisine: [], since: null, indexable: true, publicMealCount: n,
  meals: Array.from({ length: n }, (_, i) => ({ id: `meal-${String(i).padStart(4, '0')}`, src: `${STORAGE}${i}.jpg?alt=media&token=secret-${i}`, thumb: `${STORAGE}${i}-thumb.jpg?alt=media&token=secret-thumb-${i}`, caption: `Dish ${i}`, mealType: 'Dinner', username: '', at: '2026-11-05T18:00:00.000Z' })),
})

test('the cap is six', () => {
  assert.equal(PLACE_PAGE_MEALS, 6)
})

test('the aggregate picks six meals per place, skipping hidden authors, and the count still says every public meal', () => {
  const meals = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, uid: i % 3 === 0 ? 'hidden' : `diner-${i}` }))
  const verdicts = new Map(meals.map((m) => [m.uid, m.uid === 'hidden' ? { appear: false, handle: '' } : { appear: true, handle: '' }]))
  const { picked, unjudged } = pickPageMeals(meals, verdicts, PLACE_PAGE_MEALS)
  assert.deepEqual(picked.map((m) => m.id), ['m1', 'm2', 'm4', 'm5', 'm7', 'm8'], 'the six newest whose authors may appear')
  assert.deepEqual(unjudged, [])
  // Before any author is judged, only a page's worth of authors is asked about: fewer reads than the old sixty.
  const first = pickPageMeals(meals, new Map(), PLACE_PAGE_MEALS).unjudged
  assert.deepEqual(first, ['hidden', 'diner-1', 'diner-2', 'diner-4', 'diner-5'], 'the authors of the six newest meals only')
  // The aggregate builds each page with this cap, and nothing else.
  const compute = readFileSync('lib/aggregates/compute.ts', 'utf8')
  // Authors are judged over the sixty newest, as before the cap (so the count stays as truthful as it was); the page
  // is the first six of those who may appear, and nothing else is stored but one optional `cover`.
  assert.match(compute, /const listable = pickPageMeals\(e\.meals, verdicts, JUDGED_MEALS\)\.picked/)
  assert.match(compute, /const shown = listable\.slice\(0, PLACE_PAGE_MEALS\)\n\s+const meals = shown\.map\(stored\)/)
  assert.match(compute, /const cover = shown\.some\(photoAllowed\) \? undefined : listable\.slice\(PLACE_PAGE_MEALS\)\.find\(photoAllowed\)/)
  assert.doesNotMatch(compute, /MAX_MEALS_ON_PAGE/)
})

test('an aggregate written before the cap, with sixty meals, is cut to six when it is read', () => {
  const old = stored(60)
  const cut = withPageMeals(old)
  assert.equal(cut.meals.length, 6)
  assert.deepEqual(cut.meals.map((m) => m.id), old.meals.slice(0, 6).map((m) => m.id), 'the six newest, in order')
  assert.equal(cut.publicMealCount, 60, 'the count is not the number of photos shown')
  assert.equal(withPageMeals(stored(3)).meals.length, 3)
  // An aggregate from before the count existed: the meals it listed are counted before the cut, not after.
  const legacy = stored(40); delete legacy.publicMealCount
  assert.equal(withPageMeals(legacy).publicMealCount, 40)
  // Every place leaves the reader through the cap.
  const reader = readFileSync('lib/place-directory.ts', 'utf8')
  assert.match(reader, /function currentVenue\(stored: StoredPlace, venues: PublicVenue\[\]\): StoredPlace \{\n  const place = withPageMeals\(stored\)/)
})

test('what a page is handed: six meals at most, and no file address or token on any of them', () => {
  const page = pagePlace(stored(60))
  assert.equal(page.meals.length, 6)
  assert.equal(page.publicMealCount, 60)
  assert.deepEqual(Object.keys(page.meals[0]).sort(), ['at', 'caption', 'id', 'mealType', 'username'])
  assert.doesNotMatch(JSON.stringify(page), /firebasestorage|token=|secret|\.jpg/)
  // A place whose six are all drinks or pork keeps one more meal to stand for it on a pin or a standings face:
  // handed to pages by its id only, like the rest.
  const old = stored(60)
  const covered = pagePlace({ ...old, meals: old.meals.slice(0, 6), cover: old.meals[9] })
  assert.deepEqual(covered.cover, { id: 'meal-0009', caption: 'Dish 9', mealType: 'Dinner', username: '', at: '2026-11-05T18:00:00.000Z' })
  assert.doesNotMatch(JSON.stringify(covered), /firebasestorage|token=|secret/)
  assert.equal('cover' in page, false)
  // The page readers return only this shape; the stored shape leaves through one named reader, for the photo lookup.
  const reader = readFileSync('lib/place-directory.ts', 'utf8')
  for (const name of ['getPlaceDirectoryStrict', 'getPlaceDirectory', 'getDirectoryPlaceById', 'getDirectoryPlace']) assert.match(reader, new RegExp(`export async function ${name}\\([^)]*\\): Promise<PagePlace(\\[\\])?( \\| null)?>`), name)
  assert.deepEqual(reader.match(/export async function \w+\([^)]*\): Promise<StoredPlace[^>]*>/g), ['export async function getPlaceDirectoryWithSources(): Promise<StoredPlace[] | null>'])
})
