import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

// lib/print-venues.ts (D-036, 22 Dec 2026): the page address printed for a restaurant Makan has no records for.
function load(file, fixtures) {
  const exports = {}
  runInNewContext(ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, require(id) {
    if (id === 'node:crypto') return { createHash }
    if (id === '@/lib/slug') return load('lib/slug.ts')
    if (id === '@/lib/website-fixtures') return fixtures
    throw Error('Unexpected import: ' + id)
  } })
  return exports
}

test('an entry gives the page the address the app prints, kept out of search and with nothing claimed about the food', () => {
  const venue = { placeId: 'ChIJ-example', name: 'Café Été & Co', city: 'London', country: 'United Kingdom', pick: 'Crab linguine' }
  const api = load('lib/print-venues.ts', { WEBSITE_FIXTURES: true, fixturePrintVenues: [venue] })
  const page = api.printVenuePlace(venue.placeId)
  const hash = createHash('sha1').update(venue.placeId).digest('hex').slice(0, 6)
  assert.equal(page.slug, `cafe-ete-and-co-${hash}`)
  assert.equal(api.getPrintVenueByHash(hash), venue)
  assert.equal(page.indexable, false); assert.equal(page.meals.length, 0); assert(!('pick' in page))
  assert.equal(api.printVenuePlace('unknown'), null)
})
