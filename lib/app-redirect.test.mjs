import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"

import { lane } from "../scripts/share-v2-test-lane.mjs"

// Devon, 10 Dec 2026 ("i want all analytics measured over all makan assets"): /app counts each visit once on our own
// server (app_redirect_opened, never Google) by beacon, then redirects exactly as before.
const SCRIPT = readFileSync("public/app-redirect.js", "utf8")
const { cleanWebEvent, deviceClass, LINK_SOURCES } = lane().load("lib/web-event.ts")
const IOS = "https://apps.apple.com/app/id6756131450"
const ANDROID = "https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=utm_source%3Dweb%26utm_medium%3Dapp-redirect%26utm_campaign%3Dapp"
const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36",
  androidTablet: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/140 Safari/537.36",
  ipad: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  headless: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/140 Safari/537.36",
  preview: "WhatsApp/2.24 A link preview",
}

function open({ ua = UA.iphone, path = "/app", search = "", count = true, dnt, gpc = false, webdriver = false, touch = 0, beacon = true, throws = false } = {}) {
  const steps = []
  const attrs = { "data-ios": IOS, "data-android": ANDROID, "data-fallback": path.startsWith("/id") ? "/id#get" : "/#get", ...(count ? { "data-count": "" } : {}) }
  const script = { hasAttribute: name => name in attrs, getAttribute: name => attrs[name] ?? null }
  const navigator = { userAgent: ua, maxTouchPoints: touch, doNotTrack: dnt, globalPrivacyControl: gpc, webdriver,
    sendBeacon: beacon ? (url, blob) => { if (throws) throw new Error("blocked"); steps.push({ beacon: url, blob }); return true } : undefined }
  const location = { pathname: path, search, replace: url => steps.push({ redirect: url }) }
  runInNewContext(SCRIPT, { document: { currentScript: script }, navigator, location, URLSearchParams, Blob, JSON })
  return steps
}
const body = async step => JSON.parse(await step.blob.text())

test("a phone is counted once, by beacon, before it is sent to its own store", async () => {
  const steps = open({ search: "?src=qr&uid=private" })
  assert.equal(steps.length, 2)
  assert.equal(steps[0].beacon, "/api/m")
  assert.deepEqual(steps[1], { redirect: IOS })
  const sent = await body(steps[0])
  assert.deepEqual(sent, { e: "app_redirect_opened", p: "/app", platform: "ios", device: "phone", source: "qr" })
  assert.deepEqual(JSON.parse(JSON.stringify(cleanWebEvent(sent))), sent, "the server keeps every field the page sends")
})

test("each platform keeps its redirect and names itself; the Bahasa page is /id/app", async () => {
  const android = open({ ua: UA.android, path: "/id/app", search: "?src=whatsapp" })
  assert.deepEqual(android.at(-1), { redirect: ANDROID })
  assert.deepEqual(await body(android[0]), { e: "app_redirect_opened", p: "/id/app", platform: "android", device: "phone", source: "whatsapp" })
  const mac = open({ ua: UA.mac })
  assert.deepEqual(mac.at(-1), { redirect: "/#get" })
  assert.deepEqual(await body(mac[0]), { e: "app_redirect_opened", p: "/app", platform: "other", device: "computer" })
  const ipadDesktop = open({ ua: UA.mac, touch: 5 })
  assert.deepEqual(ipadDesktop.at(-1), { redirect: IOS })
  assert.equal((await body(ipadDesktop[0])).platform, "ios")
})

test("a src= value the app does not send is dropped; every one it does is kept, as in lib/web-event.ts", async () => {
  for (const src of LINK_SOURCES) assert.equal((await body(open({ search: `?src=${src}` })[0])).source, src, src)
  for (const search of ["?src=evil", "?src=Share", "?src=", "?source=qr", ""]) {
    const steps = open({ search })
    assert.equal((await body(steps[0])).source, undefined, search)
  }
})

test("crawlers, automated browsers, Do Not Track, Global Privacy Control and unconfigured builds are not counted; the redirect still runs", () => {
  for (const options of [{ ua: UA.googlebot }, { ua: UA.headless }, { ua: UA.preview }, { ua: "" }, { webdriver: true }, { dnt: "1" }, { gpc: true }, { count: false }, { beacon: false }, { throws: true }]) {
    const steps = open(options)
    assert.equal(steps.filter(step => step.beacon).length, 0, JSON.stringify(options))
    assert.equal(steps.filter(step => step.redirect).length, 1, JSON.stringify(options))
  }
})

test("the page's device patterns match lib/web-event.ts", async () => {
  for (const ua of Object.values(UA)) {
    const beacon = open({ ua }).find(step => step.beacon)
    assert.equal(beacon ? (await body(beacon)).device : null, deviceClass(ua), ua)
  }
})

test("the /app page names the tagged Play link and asks for the count only in a configured build", async () => {
  const page = async env => (await lane({ env }).load("app/[locale]/app/route.ts").GET(new Request("https://www.makanofficial.com/app"), { params: Promise.resolve({ locale: "en" }) })).text()
  const live = await page({ NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: "G-TEST123" })
  assert.ok(live.includes(`data-android="${ANDROID.replace(/&/g, "&amp;")}"`), live)
  assert.ok(live.includes(`data-ios="${IOS}"`))
  assert.match(live, /<script src="\/app-redirect\.js"[^>]* data-count><\/script>/)
  for (const env of [{}, { NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: "G-TEST123", NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES: "1" }]) {
    assert.ok(!(await page(env)).includes("data-count"), JSON.stringify(env))
  }
  assert.ok(!live.includes("googletagmanager"), "no Google on /app")
})

// Devon, 13 Dec 2026: a link to /app unfurls as the home page's card, with the home page's own words and image.
test("the /app page carries the home page's preview card, in each language, before the redirect script", async () => {
  const en = JSON.parse(readFileSync("messages/en.json", "utf8"))
  const id = JSON.parse(readFileSync("messages/id.json", "utf8"))
  for (const [locale, messages, url, image] of [
    ["en", en, "https://www.makanofficial.com/", "https://www.makanofficial.com/opengraph-image"],
    ["id", id, "https://www.makanofficial.com/id", "https://www.makanofficial.com/id/opengraph-image"],
  ]) {
    const html = await (await lane().load("app/[locale]/app/route.ts").GET(new Request(`https://www.makanofficial.com/${locale}/app`), { params: Promise.resolve({ locale }) })).text()
    const meta = (key, name) => new RegExp(`<meta ${key}="${name}" content="([^"]*)">`).exec(html)?.[1]
    const home = messages.Decision?.Metadata ?? messages.Metadata.home
    const words = [messages.Metadata.home.title, home.title]
    assert.ok(words.includes(meta("property", "og:title").replace(/&amp;/g, "&").replace(/&quot;/g, '"')), `${locale} og:title is the home page's title`)
    assert.equal(meta("property", "og:url"), url)
    assert.equal(meta("property", "og:image"), image)
    assert.equal(meta("name", "twitter:card"), "summary_large_image")
    assert.equal(meta("name", "twitter:image"), image)
    assert.ok(html.indexOf("og:image") < html.indexOf("app-redirect.js"), "tags come before the script")
    assert.ok(html.includes('<meta name="robots" content="noindex">'), "/app stays out of search")
  }
})
