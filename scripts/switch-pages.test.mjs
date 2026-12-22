// Devon, 22 Dec 2026 ("Build the pages"): pages for people replacing Beli or Zomato, or looking for a Letterboxd for food.
import assert from 'node:assert/strict'
import test from 'node:test'
import { lane } from './share-v2-test-lane.mjs'

const { beliAlternative, letterboxdForFood, zomatoIndonesia, CHECKED } = lane().load('components/switch/switch-copy.ts')
const { isIndonesianRoute } = lane().load('i18n/availability.ts')
const { playStoreUrl } = lane().load('lib/store-campaign.ts')
const pages = { beli: beliAlternative, letterboxd: letterboxdForFood, 'zomato en': zomatoIndonesia.en, 'zomato id': zomatoIndonesia.id }
const text = page => JSON.stringify(page)

test('every page says who wrote it, when it was checked and that Makan is not connected to the other app', () => {
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/)
  for (const [name, page] of Object.entries(pages)) {
    assert(page.checked.includes('{date}') && page.checked.includes('support@makanofficial.com'), name)
    assert.match(page.mark, /not affiliated with|tidak berafiliasi dengan/, name)
  }
  assert.equal(beliAlternative.mark, 'Beli is a trademark of Beli Technologies, Inc. Makan is not affiliated with, endorsed by or sponsored by Beli.', 'the approved W6 wording')
})

test('no page repeats complaints about another app, quotes its reviews or calls it invite-only', () => {
  for (const [name, page] of Object.entries(pages)) assert.doesNotMatch(text(page), /reviewers|complain|invite-only|locked|worse|terrible|scam|keluhan/i, name)
})

test('every page tells people about the location request before they download', () => {
  for (const [name, page] of Object.entries(pages)) assert.match(text(page), /needs your location|perlu akses lokasi/, name)
})

test('titles and descriptions fit a search result', () => {
  for (const [name, page] of Object.entries(pages)) {
    assert(page.metaTitle.length <= 65, `${name} title ${page.metaTitle.length}`)
    assert(page.metaDescription.length <= 160, `${name} description ${page.metaDescription.length}`)
  }
})

test('only the Zomato page has an Indonesian version, with the same sections in the same order', () => {
  assert(isIndonesianRoute('/id/zomato-indonesia'))
  assert(!isIndonesianRoute('/beli-alternative') && !isIndonesianRoute('/letterboxd-for-food'))
  const shape = page => page.sections.map(({ p, list, link }) => [p?.length ?? 0, list?.length ?? 0, link?.href ?? ''])
  assert.deepEqual(shape(zomatoIndonesia.id), shape(zomatoIndonesia.en))
})

test('each page is counted as its own campaign', () => {
  for (const name of ['beli', 'letterboxd', 'zomato']) assert(decodeURIComponent(playStoreUrl(`switch-${name}`)).endsWith(`utm_medium=switch-${name}&utm_campaign=switch_${name}`))
})
