import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// Area landing pages (SEO wave 1, 13 Dec 2026): which areas get a page, and what the page tells search engines.
const { AREAS, AREA_MIN_PLACES, AREA_MIN_RANKED, areaPageSchema, areaPages, inBox, rankedListSchema } = lane().load("lib/area-pages.ts")

const CANGGU = { lat: -8.64, lng: 115.13 }
const SOHO = { lat: 51.513, lng: -0.134 }
let n = 0
const entry = (extra = {}) => {
  n += 1
  return { placeId: `p${n}`, slug: `place-${n}-abc${String(n).padStart(3, "0")}`, hash: `abc${String(n).padStart(3, "0")}`, name: `Place ${n}`, city: "Kuta Utara, Bali", indexable: true, meals: 3, ...extra }
}
const row = (place, matchups, eatRate = 0.5) => ({ placeId: place.placeId, slug: place.slug, name: place.name, eats: 1, yeets: 1, ties: 0, matchups, eatRate,
  since: null, where: null, lat: null, lng: null, publicMeals: 1, recentCaptions: [], rank: null, cityRank: null })
const setup = (count, rankedCount, at = CANGGU, matchups = 5) => {
  const places = Array.from({ length: count }, () => entry())
  const coords = new Map(places.map(p => [p.placeId, at]))
  const rows = places.slice(0, rankedCount).map((p, i) => row(p, matchups, 1 - i / 10))
  return { places, coords, rows }
}

test("the floor is eight listed restaurants and five ranked by diners", () => {
  assert.equal(AREA_MIN_PLACES, 8)
  assert.equal(AREA_MIN_RANKED, 5)
  const pass = setup(8, 5)
  assert.deepEqual(areaPages(pass.places, pass.coords, pass.rows).map(p => p.slug), ["canggu"])
  const fewPlaces = setup(7, 5)
  assert.equal(areaPages(fewPlaces.places, fewPlaces.coords, fewPlaces.rows).length, 0)
  const fewRanked = setup(12, 4)
  assert.equal(areaPages(fewRanked.places, fewRanked.coords, fewRanked.rows).length, 0)
})

test("ranked means at or above the city floor of five matchups, in standings order", () => {
  const under = setup(10, 6, CANGGU, 4)
  assert.equal(areaPages(under.places, under.coords, under.rows).length, 0, "four matchups each is under the city floor")
  const { places, coords, rows } = setup(10, 6)
  const [page] = areaPages(places, coords, rows)
  assert.deepEqual(page.ranked.map(r => r.placeId), rows.map(r => r.placeId))
})

test("only listed restaurants inside the box count, and the list is A to Z", () => {
  const { places, coords, rows } = setup(8, 5)
  const outside = entry({ name: "Aaa Outside" })
  coords.set(outside.placeId, SOHO)
  const unlisted = entry({ name: "Aaa Unlisted", indexable: false })
  coords.set(unlisted.placeId, CANGGU)
  const located = entry({ name: "Aaa No Coordinates" })
  const [page] = areaPages([...places, outside, unlisted, located], coords, rows)
  assert.equal(page.places.length, 8)
  assert(!page.places.some(p => p.name.startsWith("Aaa")))
  assert.deepEqual(page.places.map(p => p.name), [...page.places.map(p => p.name)].sort((a, b) => a.localeCompare(b, "en-GB")))
  assert.equal(inBox(undefined, AREAS[0].box), false)
  assert.equal(inBox({ lat: null, lng: null }, AREAS[0].box), false)
})

test("a one-meal restaurant with a matchup is listed, as on the city pages", () => {
  const { places, coords, rows } = setup(8, 5)
  places[7] = { ...places[7], indexable: false, meals: 1 }
  rows.push(row(places[7], 1))
  assert.equal(areaPages(places, coords, rows)[0].places.length, 8)
})

test("Ubud is not an area: it already has a city page", () => {
  assert(!AREAS.some(a => a.slug.includes("ubud")))
  assert.deepEqual(AREAS.map(a => a.slug), ["canggu", "seminyak", "soho", "covent-garden", "mayfair", "shoreditch", "blok-m", "senopati", "kemang"])
})

test("schema: CollectionPage with a three-step crumb, A to Z list, and a ranked list on the restaurant @ids", () => {
  const { places, coords, rows } = setup(8, 5)
  const [page] = areaPages(places, coords, rows)
  for (const locale of ["en", "id"]) {
    const prefix = locale === "id" ? "/id" : ""
    const schema = areaPageSchema({ page, parent: { slug: "kuta-utara-bali", city: "Kuta Utara, Bali" }, locale, siteUrl: "https://x.test", websiteId: "w", organizationId: "o", title: "T", description: "D", crumb: "Restaurants" })
    assert.equal(schema["@id"], `https://x.test${prefix}/places/area/canggu`)
    assert.equal(schema.inLanguage, locale)
    assert.deepEqual(schema.breadcrumb.itemListElement.map(c => c.item), [`https://x.test${prefix}/places`, `https://x.test${prefix}/places/city/kuta-utara-bali`, `https://x.test${prefix}/places/area/canggu`])
    assert.equal(schema.mainEntity.numberOfItems, 8)
    assert(schema.mainEntity.itemListElement.every(i => i.item["@id"].startsWith("https://x.test/places/") && i.item["@id"].endsWith("#restaurant")))
    const ranked = rankedListSchema({ rows: page.ranked, name: "N", locale, siteUrl: "https://x.test" })
    assert.equal(ranked.itemListOrder, "https://schema.org/ItemListOrderDescending")
    assert.deepEqual(ranked.itemListElement.map(i => i.position), [1, 2, 3, 4, 5])
    assert(!JSON.stringify(ranked).includes("Rating"), "Eats are not star ratings")
  }
  const noParent = areaPageSchema({ page, parent: null, locale: "en", siteUrl: "https://x.test", websiteId: "w", organizationId: "o", title: "T", description: "D", crumb: "R" })
  assert.equal(noParent.breadcrumb.itemListElement.length, 2)
})

test("an area's A to Z leaves out a ranked place with no public meals; the ranked list keeps it (13 Dec 2026)", () => {
  const { places, coords, rows } = setup(8, 5)
  const privateOnly = entry({ indexable: false, meals: 0 })
  coords.set(privateOnly.placeId, CANGGU)
  const [page] = areaPages([...places, privateOnly], coords, [row(privateOnly, 7, 0.99), ...rows])
  assert.equal(page.places.length, 8)
  assert.equal(page.places.some(p => p.placeId === privateOnly.placeId), false)
  assert.equal(page.ranked[0].placeId, privateOnly.placeId)
})
