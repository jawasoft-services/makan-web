import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// Devon, 10 Dec 2026: Google Play links say where on the site they were pressed (Play Console campaigns).
const { playStoreUrl } = lane().load("lib/store-campaign.ts")
const { GOOGLE_PLAY_URL, APP_STORE_URL } = lane().load("lib/links.ts")
const referrer = url => new URL(url).searchParams.get("referrer")

test("a Play link carries utm_source=web, the button's surface and its page from the fixed list, in Play's referrer", () => {
  assert.equal(playStoreUrl("hero"), `${GOOGLE_PLAY_URL}&referrer=utm_source%3Dweb%26utm_medium%3Dhero%26utm_campaign%3Dhome`)
  for (const [surface, page] of [["menu", "site"], ["restaurant-qr", "table_card"], ["table-invite", "invite"], ["taste-invite", "taste"], ["place-link", "place"], ["app-redirect", "app"], ["claim", "claim"], ["share", "share"]]) {
    assert.equal(referrer(playStoreUrl(surface)), `utm_source=web&utm_medium=${surface}&utm_campaign=${page}`, surface)
  }
  const url = new URL(playStoreUrl("place"))
  assert.equal(url.origin + url.pathname, "https://play.google.com/store/apps/details")
  assert.equal(url.searchParams.get("id"), "com.makanofficial.makanapp")
})

test("an unlisted surface reads other, never the value passed in", () => {
  for (const surface of ["Dewi's link", "<script>", "", "toString", "__proto__"]) {
    assert.equal(referrer(playStoreUrl(surface)), "utm_source=web&utm_medium=other&utm_campaign=other", surface)
  }
})

test("the referrer holds no l= pair, so the app's first-open handoff ignores it; the App Store link is untouched", () => {
  for (const surface of ["hero", "menu", "share", "app-redirect"]) assert.ok(!referrer(playStoreUrl(surface)).split("&").some(part => part.startsWith("l=")))
  assert.equal(APP_STORE_URL, "https://apps.apple.com/app/id6756131450")
  assert.equal(GOOGLE_PLAY_URL, "https://play.google.com/store/apps/details?id=com.makanofficial.makanapp")
})
