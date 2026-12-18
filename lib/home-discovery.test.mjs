import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lane } from '../scripts/share-v2-test-lane.mjs'

const { homeDiscovery } = lane().load('lib/home-discovery.ts')
const places = ['cafe', 'kitchen', 'unlisted'].map(name => ({
  name, placeId: name, indexable: name === 'kitchen', city: 'London', slug: name + '-f10001',
}))
const rows = [{ placeId: 'cafe', matchups: 2 }, { placeId: 'unlisted', matchups: 0 }]
const held = always => ({ status: 'ready', venues: [
  { placeId: 'kitchen', holderName: 'Private', holderPhoto: 'secret', notes: { always, another: 'other' } },
  { placeId: 'unlisted', notes: { always: 'Never public' } },
] })

test('home search exposes only public venue fields and preserves one complete order', () => {
  const dish = 'Grilled prawns, flatbread with garlic, slow cooked lamb, spiced carrots and lemon tart'
  assert.deepEqual(homeDiscovery(places, rows, held(dish)), [
    { slug: 'kitchen-f10001', name: 'kitchen', city: 'London', dish },
    { slug: 'cafe-f10001', name: 'cafe', city: 'London', dish: '' },
  ])
})

test('missing, disabled, unavailable and unsuitable orders leave restaurants searchable without an invented recommendation', () => {
  for (const state of [{ status: 'disabled' }, { status: 'unavailable' }, { status: 'ready', venues: [] },
    held(' '), held('Coffee'), held('Pork chops')]) {
    assert.deepEqual(homeDiscovery(places, rows, state).map(p => [p.name, p.dish]), [['cafe', ''], ['kitchen', '']])
  }
  assert.deepEqual(homeDiscovery([], rows, held('Prawns')), [])
})
