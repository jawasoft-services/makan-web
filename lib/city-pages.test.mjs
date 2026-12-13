import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// City landing pages: which cities get a page, and what the page tells search engines.
const { CITY_PAGE_MIN_PLACES, cityPageSchema, cityPages, citySlug, isListed } = lane().load("lib/city-pages.ts")

let n = 0
const entry = (city, extra = {}) => {
  n += 1
  return { placeId: `p${n}`, slug: `place-${n}-abc${String(n).padStart(3, "0")}`, hash: `abc${String(n).padStart(3, "0")}`, name: `Place ${n}`, city, indexable: true, meals: 3, ...extra }
}
const many = (city, count, extra = {}) => Array.from({ length: count }, () => entry(city, extra))
const none = new Set()

test("a city needs four listed restaurants, however few meals they have", () => {
  assert.equal(CITY_PAGE_MIN_PLACES, 4)
  const leeds = many("Leeds", 4, { meals: 1, indexable: false })
  const pages = cityPages([...many("London", 4), ...many("Cork", 3), ...leeds], new Set(leeds.map(p => p.placeId)))
  assert.deepEqual(pages.map(p => p.city).sort(), ["Leeds", "London"])
  assert.deepEqual(pages.find(p => p.city === "Leeds").places.map(p => p.meals), [1, 1, 1, 1])
})

test("only restaurants the directory lists count, and matchups list a one-meal place", () => {
  const thin = many("Bogor", 4, { indexable: false, meals: 2 })
  assert.equal(cityPages(thin, none).length, 0)
  const pages = cityPages(thin, new Set(thin.map(p => p.placeId)))
  assert.equal(pages[0].places.length, 4)
  assert.equal(isListed({ placeId: "x", indexable: false }, new Set(["x"])), true)
  assert.equal(isListed({ placeId: "x", indexable: false }, none), false)
})

test("slugs match the standings city slugs, and unlocated or non-Latin labels get no page", () => {
  assert.equal(citySlug("Kuta Utara, Bali"), "kuta-utara-bali")
  assert.equal(citySlug("Tangerang Selatan"), "tangerang-selatan")
  assert.equal(citySlug("București"), "bucuresti")
  assert.equal(citySlug("الدوحة"), null)
  const pages = cityPages([...many(null, 5), ...many("", 5), ...many("เชียงใหม่", 5), ...many("Kuta Utara, Bali", 4)], none)
  assert.deepEqual(pages.map(p => [p.slug, p.city]), [["kuta-utara-bali", "Kuta Utara, Bali"]])
})

test("largest city first, restaurants A to Z", () => {
  const pages = cityPages([
    entry("Jakarta", { name: "Warung Z" }), entry("Jakarta", { name: "Ayam A" }), entry("Jakarta", { name: "Mie M" }), entry("Jakarta", { name: "Bakso B" }),
    ...many("London", 5),
  ], none)
  assert.deepEqual(pages.map(p => p.city), ["London", "Jakarta"])
  assert.deepEqual(pages[1].places.map(p => p.name), ["Ayam A", "Bakso B", "Mie M", "Warung Z"])
})

test("JSON-LD is a CollectionPage of Restaurant @ids with the shared site nodes and no ratings", () => {
  const [page] = cityPages(many("Jakarta", 4), none)
  const schema = cityPageSchema({ page, locale: "id", siteUrl: "https://www.makanofficial.com", websiteId: "https://www.makanofficial.com/#website",
    organizationId: "https://www.makanofficial.com/#organization", title: "Restoran di Jakarta: pilihan pesanan", description: "d", crumb: "Restoran" })
  assert.equal(schema["@type"], "CollectionPage")
  assert.equal(schema["@id"], "https://www.makanofficial.com/id/places/city/jakarta")
  assert.equal(schema.inLanguage, "id")
  assert.deepEqual(schema.isPartOf, { "@id": "https://www.makanofficial.com/#website" })
  assert.deepEqual(schema.publisher, { "@id": "https://www.makanofficial.com/#organization" })
  assert.equal(schema.breadcrumb.itemListElement[0].item, "https://www.makanofficial.com/id/places")
  assert.equal(schema.mainEntity.numberOfItems, 4)
  const first = schema.mainEntity.itemListElement[0]
  assert.equal(first.url, `https://www.makanofficial.com/id/places/${page.places[0].slug}`)
  assert.equal(first.item["@id"], `https://www.makanofficial.com/places/${page.places[0].slug}#restaurant`)
  assert.doesNotMatch(JSON.stringify(schema), /rating|review|star|eats|yeets/i)
})

test("the A to Z leaves out a place in matchups with no public meals (13 Dec 2026)", () => {
  const listed = many("Jakarta", 4)
  const privateOnly = entry("Jakarta", { indexable: false, meals: 0 })
  const [page] = cityPages([...listed, privateOnly], new Set([privateOnly.placeId]))
  assert.equal(page.places.length, 4)
  assert.equal(page.places.some(p => p.placeId === privateOnly.placeId), false)
  assert.equal(isListed(privateOnly, new Set([privateOnly.placeId])), true, "it stays listed for standings and its own page")
})
