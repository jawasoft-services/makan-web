import assert from "node:assert/strict"
import test from "node:test"

import { lane, fence, meal, user } from "../scripts/share-v2-test-lane.mjs"

// The homepage Apple Maps phone (lib/meal-map-data.ts) against the fake Firestore: which meals count, where each pin
// goes, and which photo it shows. A Google coordinate never reaches the map: Makan-owned or OpenStreetMap positions are
// named, everything else is an unnamed random point in a cell.
const own = (lat, lng, source = "first_party") => ({ latitude: lat, longitude: lng, confidence: "multiple_observations", provenance: { source } })

function seeded() {
  const modules = lane()
  modules.useCache()
  const { seed } = modules
  for (const key of [...seed.keys()]) if (key.startsWith("meals/")) seed.delete(key)
  seed.set("users/good", user({ username: "good_one" })); seed.set("users/good/private/age", { birthYear: 1990 })
  seed.set("users/minor", user({ username: "minor_one" })); seed.set("users/minor/private/age", { birthYear: 2016, underMinimum: true })
  seed.set("users/fenced", user({ username: "fenced_one" })); seed.set("users/fenced/private/age", { birthYear: 1990 }); seed.set(fence("fenced"), { at: 1 })
  seed.set("restaurants/first", { displayName: "First Party Kitchen", state: "active", centroid: own(51.51491, -0.16359) })
  seed.set("restaurants/owner", { displayName: "Owner Pin Cafe", state: "active", centroid: own(-8.65, 115.12, "verified_operator") })
  seed.set("restaurants/google", { displayName: "Google Pin Grill", state: "active", latitude: 51.5, longitude: -0.1, centroid: { latitude: 51.5, longitude: -0.1, confidence: "high", provenance: { source: "google_places" } } })
  seed.set("restaurants/test", { displayName: "Test Venue", state: "active", isTestVenue: true, centroid: own(1, 1) })
  for (let i = 0; i < 3; i++) seed.set(`meals/first-${i}`, meal({ userID: "good", placeProviderId: "first", locationName: "First Party Kitchen" }))
  seed.set("meals/owner-0", meal({ userID: "good", placeProviderId: "owner", locationName: "Owner Pin Cafe" }))
  seed.set("meals/google-0", meal({ userID: "good", placeProviderId: "google", locationName: "Google Pin Grill" }))
  seed.set("meals/test-0", meal({ userID: "good", placeProviderId: "test", locationName: "Test Venue" }))
  seed.set("meals/private", meal({ userID: "good", placeProviderId: "first", isPublic: false }))
  seed.set("meals/deleted", meal({ userID: "good", placeProviderId: "first", isDeleted: true }))
  seed.set("meals/minor", meal({ userID: "minor", placeProviderId: "first" }))
  seed.set("meals/fenced", meal({ userID: "fenced", placeProviderId: "first" }))
  seed.set("meals/delivery", meal({ userID: "good", placeProviderId: "first", locationName: "GoFood order" }))
  return modules
}

test("the meal map names only Makan-owned positions, hides Google's and counts only meals a public page may show", async () => {
  const modules = seeded()
  const { getMealMap } = modules.load("lib/meal-map-data.ts")
  const map = await getMealMap()
  assert.ok(map, "the map reads")
  const named = Object.fromEntries(map.venues.filter((v) => v[3]).map(([lat, lng, n, name]) => [name, { lat, lng, n }]))
  assert.deepEqual(Object.keys(named).sort(), ["First Party Kitchen", "Owner Pin Cafe"])
  assert.deepEqual(named["First Party Kitchen"], { lat: 51.51491, lng: -0.16359, n: 3 })
  assert.equal(named["Owner Pin Cafe"].n, 1)
  // The Google-placed venue is drawn, unnamed, somewhere in its ~1 km London cell, never at Google's point.
  const unnamed = map.venues.filter((v) => !v[3])
  assert.equal(unnamed.length, 1)
  const [lat, lng, n] = unnamed[0]
  assert.equal(n, 1)
  assert.ok(lat >= 51.5 && lat < 51.51 && lng >= -0.1 && lng < -0.09, `in the cell: ${lat}, ${lng}`)
  assert.notDeepEqual([lat, lng], [51.5, -0.1])
  assert.equal(map.meals, 5)
})

test("a random spot is fixed per venue, inside its cell, and independent of the point inside the cell", () => {
  const { cellPoint } = lane().load("lib/meal-map-data.ts")
  const a = cellPoint("venue-a", 51.5012, -0.1234), b = cellPoint("venue-a", 51.5088, -0.1291)
  assert.deepEqual(a, b, "two points in one cell give the same spot")
  assert.deepEqual(cellPoint("venue-a", 51.5012, -0.1234), a, "the same every day")
  assert.notDeepEqual(cellPoint("venue-b", 51.5012, -0.1234), a)
  const bali = cellPoint("venue-c", -8.6512, 115.1302)
  assert.ok(bali[0] >= -8.7 && bali[0] < -8.65 && bali[1] >= 115.1 && bali[1] < 115.15, "about 5 km cells outside London")
})

test("a Google-sourced or malformed centroid is never a map position", async () => {
  const { ownPosition } = lane().load("lib/meal-map-data.ts")
  assert.equal(ownPosition({ latitude: 1, longitude: 2, provenance: { source: "google_places" } }), null)
  assert.equal(ownPosition({ latitude: 1, longitude: 2, provenance: { source: "provider" } }), null)
  assert.equal(ownPosition({ latitude: 1, longitude: 2 }), null)
  assert.equal(ownPosition({ latitude: 91, longitude: 2, provenance: { source: "first_party" } }), null)
  assert.equal(ownPosition(null), null)
  assert.deepEqual(ownPosition({ latitude: 1.123456, longitude: 2, provenance: { source: "first_party" } }), [1.12346, 2])
})

test("clips, fallback plates and flagged photos never replace a safe pin or remove a venue", async () => {
  const modules = seeded()
  const pinMeal = (id, place, time) => modules.seed.set(`meals/${id}`, meal({
    userID: "good", placeProviderId: place, caption: "Dinner", createdAt: { toMillis: () => time },
  }))
  pinMeal("safe-meal", "first", 1)
  pinMeal("0C8ceVVtx8I6IPj4C2dJ", "first", 2) // feed clip
  pinMeal("1RsPjuyj2LrCnQmcRHNC", "first", 3) // fallback plate
  pinMeal("475XnxGddSEaYrSXRPeO", "first", 4) // flagged drink
  modules.seed.delete("meals/owner-0")
  pinMeal("692APlnWDcYcsYCT1sbL", "owner", 5) // flagged photo, no alternative
  const { getMealMap } = modules.load("lib/meal-map-data.ts")
  const map = await getMealMap()
  const first = map.venues.find(v => v[3] === "First Party Kitchen")
  const owner = map.venues.find(v => v[3] === "Owner Pin Cafe")
  assert.deepEqual([first[2], first[4]], [7, "safe-meal"])
  assert.deepEqual([owner[2], owner[4]], [1, ""])
})
