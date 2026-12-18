import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { lane } from '../scripts/share-v2-test-lane.mjs'

const { homeMeals, canUsePinPhoto } = lane().load('lib/home-meals.ts')
const live = (id, dish, venue = 'Kitchen') => ({ id, dish, venue, tagged: true })

test('a short wall fills eight spots with reviewed dishes, excluding the hero and carbonara', () => {
  const backup = homeMeals([])
  assert.equal(backup.length, 8)
  assert.equal(new Set(backup.map(m => m.id)).size, 8)
  assert.ok(backup.every(m => m.plate && !canUsePinPhoto(m.id)))
  assert.doesNotMatch(backup.map(m => m.dish).join(' '), /carbonara|harissa prawns/i)
  assert.equal(backup[3].dish, 'Biang biang')
})

test('only menu matches displace the backup dishes, with no clip, photo or dish repeats', () => {
  const [plate] = homeMeals([])
  const result = homeMeals([
    { ...live('caption-only', 'A very good lunch'), tagged: false },
    live('3mFSCNvcHvd3aHIDoY5M', 'Already in a clip'),
    live('475XnxGddSEaYrSXRPeO', 'Lunch'),
    live('other-photo', 'Harissa prawns', 'Kendal Street Kitchen'),
    live(plate.id, 'Sashimi'), live(plate.id, 'Another name'),
    live('second-photo', ' SASHIMI '), live('another-place', 'Sashimi', 'Bistro'),
  ])
  assert.equal(result.length, 8)
  assert.deepEqual(result.filter(m => !m.plate).map(m => m.id), [plate.id, 'another-place'])
  assert.equal(new Set(result.map(m => m.id)).size, 8)
})

test('a full wall keeps its order and exact names', () => {
  const wall = Array.from({ length: 12 }, (_, i) => live('sample-' + i, 'Bakmi ' + i))
  assert.deepEqual(homeMeals(wall).map(m => m.dish), wall.slice(0, 8).map(m => m.dish))
})

test('the homepage never repeats map clip meals or reuses manually excluded photos', () => {
  const { mapClipPhotos, manualExclusions } = JSON.parse(readFileSync(new URL('./home-photo-review.json', import.meta.url)))
  assert.ok(mapClipPhotos.length > 0)
  assert.ok(manualExclusions.includes('InnMsR7ZKedM3AORaOHi'))
  const ids = [...mapClipPhotos, ...manualExclusions]
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.every(id => !canUsePinPhoto(id)))
  assert.deepEqual(homeMeals(ids.map((id, index) => live(id, 'Meal ' + index))), homeMeals([]))
})
