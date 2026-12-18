import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lane } from '../scripts/share-v2-test-lane.mjs'

const { discoveryMatches, singleRestaurant, resultPath } = lane().load('lib/home-discovery-search.ts')
const kitchen = {
  name: 'Kendal Street Kitchen', slug: 'kendal', dish: 'Harissa prawns, focaccia', city: 'London',
  cuisine: ['Mediterranean'], area: ['Connaught Village'],
}
const cafe = { name: 'Café', slug: 'cafe', dish: '', city: 'London' }
const guide = { label: kitchen.name, kind: 'guide', path: '/blog/kendal-street-kitchen', terms: ['Mediterranean', 'London'] }
const search = { picks: [kitchen, cafe], destinations: [guide], unavailable: false }
const matches = value => discoveryMatches(search, value)

test('featured places, guides and every eligible restaurant remain separate', () => {
  assert.equal(matches('').picks.length, 2)
  assert.deepEqual(matches('CAFE london').picks, [cafe])
  assert.deepEqual(matches('village mediterranean').picks, [kitchen])
  assert.deepEqual(matches('Mediterranean').destinations, [guide])
  assert.deepEqual(matches('focaccia').picks, [kitchen])
  assert.deepEqual(matches('!!!').picks, [])
  assert.deepEqual(matches('!!!').destinations, [])
})

test('only an unambiguous restaurant or order can open directly', () => {
  for (const query of ['Kendal', 'prawns']) assert.equal(singleRestaurant(matches(query), query), kitchen)
  for (const query of ['', '!!', 'London', 'Village', 'Mediterranean', 'unknown']) {
    assert.equal(singleRestaurant(matches(query), query), null)
  }
})

test('query and map context round trip without turning punctuation into query parameters', () => {
  const value = 'Café & Roti #2 / 餐厅?'
  const path = resultPath('/id/places', value, true)
  const url = new URL(path, 'https://example.com')
  assert.equal(url.pathname, '/id/places')
  assert.equal(url.searchParams.get('q'), value)
  assert.equal(url.searchParams.get('view'), 'map')
  assert.equal(url.hash, '')
  assert.equal(resultPath('/places', ''), '/places')
  assert.equal(resultPath('/partner', 'Kendal Street'), '/partner?q=Kendal+Street')
})
