import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { runInNewContext } from "node:vm"
import ts from "typescript"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// iPhone restore, part 2 (Devon, 19 Dec 2026, "Yes, all three (Rec.)", B2): "+ Post a meal here" is the venue's app link.
const require = createRequire(import.meta.url)
const { NextRequest } = require("next/server")
const { placeAppLink, appLinkStoreUrl } = lane().load("lib/store-carry.ts")
const { APP_STORE_URL } = lane().load("lib/links.ts")
const CARRY = "https://www.makanofficial.com/p/ChIJknownplace01"

test("the app link is the venue's apex address with the button's surface, for the venue's own buttons only", () => {
  for (const surface of ["place-hero", "restaurant-qr", "place"]) assert.equal(placeAppLink(CARRY, surface), `https://makanofficial.com/p/ChIJknownplace01?get=${surface}`)
  for (const surface of ["place-tile", "claim", "menu", "", "__proto__"]) assert.equal(placeAppLink(CARRY, surface), undefined, surface)
  for (const carry of [undefined, "", "https://makanofficial.com/p/ChIJknownplace01", "https://www.makanofficial.com/claim/abc", "https://evil.example/p/ChIJknownplace01", `${CARRY}/dish`, `${CARRY}?x=1`, "https://www.makanofficial.com/p/short"]) {
    assert.equal(placeAppLink(carry, "place-hero"), undefined, String(carry))
  }
})

test("an app link that reached the site goes to the App Store; any other address or get is the site's", () => {
  assert.equal(appLinkStoreUrl("/p/ChIJknownplace01", new URLSearchParams("get=place-hero")), APP_STORE_URL)
  for (const [path, query] of [["/p/ChIJknownplace01", ""], ["/p/ChIJknownplace01", "get=menu"], ["/p/ChIJknownplace01", "get=https://evil.example"], ["/id/p/ChIJknownplace01", "get=place"], ["/p/ChIJknownplace01/dish1", "get=place"], ["/p/short", "get=place"], ["/places/warung-bu-sri-abc123", "get=place"]]) {
    assert.equal(appLinkStoreUrl(path, new URLSearchParams(query)), undefined, `${path}?${query}`)
  }
})

test("with the App Store provider token set, the forward carries the button's campaign (lib/store-campaign.ts appStoreUrl)", () => {
  const token = path => (path === "lib/store-campaign.ts" ? readFileSync(path, "utf8").replace('export const APP_STORE_PROVIDER_TOKEN = ""', 'export const APP_STORE_PROVIDER_TOKEN = "123456"') : null)
  const { appLinkStoreUrl: forward } = lane({ source: token }).load("lib/store-carry.ts")
  assert.equal(forward("/p/ChIJknownplace01", new URLSearchParams("get=place-hero")), `${APP_STORE_URL}?pt=123456&ct=place_hero&mt=8`)
  assert.equal(forward("/p/ChIJknownplace01", new URLSearchParams("get=restaurant-qr")), `${APP_STORE_URL}?pt=123456&ct=table_card&mt=8`)
})

test("the proxy sends /p/<placeId>?get=<surface> to the App Store in one hop on either host, uncached", () => {
  const proxy = lane({ env: {} }).load("proxy.ts").proxy
  for (const host of ["makanofficial.com", "www.makanofficial.com"]) {
    const response = proxy(new NextRequest(`https://${host}/p/ChIJknownplace01?get=place-hero`, { headers: { host } }))
    assert.equal(response.status, 302, host)
    assert.equal(response.headers.get("location"), APP_STORE_URL, host)
    assert.equal(response.headers.get("cache-control"), "private, no-store", host)
  }
  // Without a known get, the apex still goes to www as before.
  const apex = proxy(new NextRequest("https://makanofficial.com/p/ChIJknownplace01?get=menu", { headers: { host: "makanofficial.com" } }))
  assert.equal(apex.status, 308)
  assert.equal(apex.headers.get("location"), "https://www.makanofficial.com/p/ChIJknownplace01?get=menu")
})

// lib/phone-store.ts appLinkOnClick, run as the browser runs it.
function phoneStore(userAgent) {
  const code = ts.transpileModule(readFileSync("lib/phone-store.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}, copied = [], location = { href: "https://www.makanofficial.com/places/x" }
  const carry = { phoneKind: () => (/iphone/i.test(userAgent) ? "ios" : /android/i.test(userAgent) ? "android" : "other"), goToStoreWithLink: async () => { location.href = "store" } }
  const stubs = { react: { useSyncExternalStore: () => null }, "@/lib/carry-link": carry, "@/lib/links": { APP_STORE_URL }, "@/lib/store-campaign": { playStoreUrl: () => "play", appStoreUrl: () => APP_STORE_URL } }
  runInNewContext(code, { exports, require: id => stubs[id], navigator: { clipboard: { writeText: async text => { copied.push(text) } } }, window: { location } })
  return { ...exports, copied, location }
}

test("on an iPhone the orange button copies the venue link, then follows the app link", async () => {
  const run = phoneStore("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)")
  let prevented = false
  const fallback = () => { throw new Error("the store press must not run") }
  await run.appLinkOnClick(CARRY, placeAppLink(CARRY, "place-hero"), fallback)({ preventDefault: () => { prevented = true } })
  assert.equal(prevented, true)
  assert.deepEqual(run.copied, [CARRY])
  assert.equal(run.location.href, "https://makanofficial.com/p/ChIJknownplace01?get=place-hero")
})

test("on Android, a computer, or without an app link, the button's own store press runs as before", async () => {
  for (const ua of ["Mozilla/5.0 (Linux; Android 15)", "Mozilla/5.0 (Macintosh)"]) {
    const run = phoneStore(ua)
    let ran = 0
    await run.appLinkOnClick(CARRY, placeAppLink(CARRY, "place"), () => { ran++ })({ preventDefault() {} })
    assert.equal(ran, 1, ua)
    assert.deepEqual(run.copied, [], ua)
  }
  const run = phoneStore("iPhone")
  const fallback = () => {}
  assert.equal(run.appLinkOnClick(CARRY, undefined, fallback), fallback)
  assert.equal(run.appLinkOnClick(undefined, "x", fallback), fallback)
})

test("StoreButtons gives the app link to the orange button only; the store badges keep the store press", () => {
  const source = readFileSync("components/site/StoreButtons.tsx", "utf8")
  assert.match(source, /appLinkOnClick\(carry, placeAppLink\(carry, location\), onClick\)/)
  assert.match(source, /appStoreUrl\(location\), onOrange\)\}/)
  assert.equal(source.match(/onOrange/g).length, 2)
})
