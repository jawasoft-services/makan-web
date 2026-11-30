import assert from 'node:assert/strict'
import test from 'node:test'

import { placeAuthorVerdict as authorVerdict } from '../profile-visibility.ts'
import { pickPageMeals } from './page-meals.ts'

const YEAR = 2026
const user = (extra = {}) => ({ name: 'Dewi Lestari', username: 'dewi', accountStatus: 'active', profileSetupCompletedAt: '2026-01-01', ...extra })
const adult = { birthYear: 1994 }
const on = { enabled: true }

test('a diner with venue visibility on is named', () => {
  assert.deepEqual(authorVerdict(user(), adult, false, on, YEAR), { appear: true, handle: 'dewi' })
})

test('a diner who turned venue visibility off is listed but never named', () => {
  assert.deepEqual(authorVerdict(user(), adult, false, { enabled: false }, YEAR), { appear: true, handle: '' })
  assert.deepEqual(authorVerdict(user(), adult, false, undefined, YEAR), { appear: true, handle: '' })
})

test('banned, spam, under-age and deleting accounts are not listed at all', () => {
  assert.equal(authorVerdict(user({ accountStatus: 'banned' }), adult, false, on, YEAR).appear, false)
  assert.equal(authorVerdict(user({ isSpam: true }), adult, false, on, YEAR).appear, false)
  assert.equal(authorVerdict(user(), { birthYear: 2016 }, false, on, YEAR).appear, false)
  assert.equal(authorVerdict(user(), adult, true, on, YEAR).appear, false)
  assert.equal(authorVerdict(undefined, adult, false, on, YEAR).appear, false)  // no account record: a deleted account, never listed
})

test('the page skips hidden authors, fills from further down, and waits for unjudged ones', () => {
  const meals = [{ id: 'a', uid: 'u1' }, { id: 'b', uid: 'u2' }, { id: 'c', uid: '' }, { id: 'd', uid: 'u3' }]
  const first = pickPageMeals(meals, new Map(), 3)
  assert.deepEqual(first.unjudged.sort(), ['u1', 'u2'])   // two waiting + the unnamed meal fill the three slots
  const second = pickPageMeals(meals, new Map([['u1', { appear: true, handle: 'one' }], ['u2', { appear: false, handle: '' }]]), 3)
  assert.deepEqual(second.unjudged, ['u3'])               // u2 is hidden, so the next one down is asked for
  const v = new Map([['u1', { appear: true, handle: 'one' }], ['u2', { appear: false, handle: '' }], ['u3', { appear: true, handle: '' }]])
  const done = pickPageMeals(meals, v, 3)
  assert.deepEqual(done.picked.map((m) => [m.id, m.handle]), [['a', 'one'], ['c', ''], ['d', '']])
  assert.deepEqual(done.unjudged, [])
})

test("a page asks only for the authors it could show: a page's worth at a time", () => {
  const meals = Array.from({ length: 10 }, (_, i) => ({ id: String(i), uid: `u${i}` }))
  assert.deepEqual(pickPageMeals(meals, new Map(), 3).unjudged, ['u0', 'u1', 'u2'])
  // two of the first three are hidden: the next round asks for two more, not the rest of the list
  const v = new Map([['u0', { appear: true, handle: '' }], ['u1', { appear: false, handle: '' }], ['u2', { appear: false, handle: '' }]])
  assert.deepEqual(pickPageMeals(meals, v, 3).unjudged, ['u3', 'u4'])
})
