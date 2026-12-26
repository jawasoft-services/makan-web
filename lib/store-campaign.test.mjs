import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// Devon, 10 Dec 2026: Google Play links say where on the site they were pressed (Play Console campaigns).
const { playStoreUrl } = lane().load("lib/store-campaign.ts")
const { GOOGLE_PLAY_URL, APP_STORE_URL } = lane().load("lib/links.ts")
const referrer = url => new URL(url).searchParams.get("referrer")

test("a Play link carries utm_source=web, the button's surface and its page from the fixed list, in Play's referrer", () => {
  assert.equal(playStoreUrl("hero"), `${GOOGLE_PLAY_URL}&referrer=utm_source%3Dweb%26utm_medium%3Dhero%26utm_campaign%3Dhome`)
  for (const [surface, page] of [["home-popup", "home_popup"], ["menu", "site"], ["restaurant-qr", "table_card"], ["table-invite", "invite"], ["taste-invite", "taste"], ["place-link", "place"], ["app-redirect", "app"], ["claim", "claim"], ["share", "share"]]) {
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

// Devon, 19 Dec 2026, "Yes, all three (Rec.)" (part 3, C1): App Store links carry Apple's campaign token per page kind.
const { readFileSync } = await import("node:fs")
const withToken = token => lane({ source: path => (path === "lib/store-campaign.ts" ? readFileSync(path, "utf8").replace('export const APP_STORE_PROVIDER_TOKEN = ""', `export const APP_STORE_PROVIDER_TOKEN = ${JSON.stringify(token)}`) : null) }).load("lib/store-campaign.ts")

test("until the provider token is pasted in, every App Store link is the plain listing, as before", () => {
  const { appStoreUrl, APP_STORE_PROVIDER_TOKEN } = lane().load("lib/store-campaign.ts")
  assert.equal(APP_STORE_PROVIDER_TOKEN, "")
  for (const surface of ["place-hero", "menu", "claim", "<script>"]) assert.equal(appStoreUrl(surface), APP_STORE_URL, surface)
  for (const token of ["abc", "12 3", "1&ct=x"]) assert.equal(withToken(token).appStoreUrl("place"), APP_STORE_URL, token)
})

test("with the token, an App Store link carries pt, the Play campaign name as ct, and mt=8; an unlisted surface reads other", () => {
  const { appStoreUrl } = withToken("123456")
  for (const [surface, ct] of [["place-hero", "place_hero"], ["place", "place"], ["restaurant-qr", "table_card"], ["home-end", "home"], ["maitre-d", "maitre_d"], ["app-redirect", "app"], ["claim", "claim"], ["menu", "site"], ["toString", "other"], ["<script>", "other"]]) {
    const url = new URL(appStoreUrl(surface))
    assert.equal(url.origin + url.pathname, APP_STORE_URL, surface)
    assert.deepEqual([...url.searchParams], [["pt", "123456"], ["ct", ct], ["mt", "8"]], surface)
    assert.match(ct, /^[A-Za-z0-9_]{1,30}$/, "Apple: up to 30 letters, digits and listed punctuation")
  }
})

test("every App Store button on the site goes through appStoreUrl with its own surface", () => {
  const files = ["components/site/StoreButtons.tsx", "components/places/AppTileLink.tsx", "lib/phone-store.ts", "lib/carry-link.ts", "app/[locale]/claim/[token]/GetAppLink.tsx", "components/agr/AgrHome.tsx", "components/home/SimpleHome.tsx", "components/home/SimpleMaitred.tsx", "components/home/regular/RegularHome.tsx", "components/journey/Journey.tsx", "components/site/FunnelClose.tsx", "components/site/SiteHeader.tsx", "components/press/PressPage.tsx", "app/[locale]/app/route.ts"]
  for (const file of files) {
    const source = readFileSync(file, "utf8")
    assert.match(source, /appStoreUrl\(/, file)
    assert.doesNotMatch(source, /href=\{APP_STORE_URL\}|data-ios="\$\{APP_STORE_URL\}"/, file)
  }
})
