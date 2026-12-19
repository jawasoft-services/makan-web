import assert from "node:assert/strict"
import test from "node:test"

import { GET } from "./route.ts"

const SHARED = [
  { "/": "/claim/*", comment: "Open a venue claim link in Makan" },
  { "/": "/id/claim/*", comment: "Open an Indonesian venue claim link in Makan" },
  { "/": "/p/*", comment: "Open a restaurant or dish link in Makan" },
  { "/": "/id/p/*", comment: "Open an Indonesian restaurant or dish link in Makan" },
  { "/": "/verified", comment: "Return to Makan after verifying an email address" },
  { "/": "/places/city/*", exclude: true, comment: "City lists stay on the website" },
  { "/": "/id/places/city/*", exclude: true, comment: "City lists stay on the website" },
  { "/": "/places/area/*", exclude: true, comment: "Area lists stay on the website" },
  { "/": "/id/places/area/*", exclude: true, comment: "Area lists stay on the website" },
  { "/": "/places/*", comment: "Open a shared venue link in Makan" },
  { "/": "/id/places/*", comment: "Open an Indonesian shared venue link in Makan" },
  { "/": "/meal/*", comment: "Open a shared meal link in Makan" },
  { "/": "/id/meal/*", comment: "Open an Indonesian shared meal link in Makan" },
  { "/": "/u/*", comment: "Open a shared profile link in Makan" },
  { "/": "/id/u/*", comment: "Open an Indonesian shared profile link in Makan" },
  { "/": "/help/*", comment: "Open a helper invite link in Makan" },
]

test("AASA claims complete fragment-bearing table invites, claim, restaurant/dish, shared venue/meal/profile, helper invite links and the email-verified return", async () => {
  const response = GET()
  const { applinks } = await response.json()

  assert.equal(response.status, 200)
  assert.match(response.headers.get("content-type"), /^application\/json/)
  assert.deepEqual(applinks.apps, [])
  assert.deepEqual(applinks.details, [{
    appIDs: ["T3Z49Z9YUB.com.makanofficial.makanapp"],
    components: [{
      "/": `/invite/${"?".repeat(12)}`,
      "#": `s=${"?".repeat(43)}`,
      comment: "Open a complete table invite in Makan",
    }, ...SHARED],
  }, {
    appIDs: ["T3Z49Z9YUB.com.makanofficial.makandev"],
    components: SHARED,
  }])
})

// iOS takes the first component whose path pattern matches ("*" is any run of characters, "?" one character); an
// exclude match keeps the link on the website. Fragments are ignored here: the invite component is not under test.
function opensApp(components, path) {
  for (const c of components) {
    if (c["#"]) continue
    const re = new RegExp(`^${c["/"].replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`)
    if (re.test(path)) return !c.exclude
  }
  return false
}

test("shared links open the app; city, area and directory lists stay on the website", async () => {
  const { applinks } = await GET().json()
  const [store] = applinks.details
  for (const path of ["/places/ma-cuisine-kew-1a2b3c", "/id/places/ma-cuisine-kew-1a2b3c", "/meal/abc123", "/id/meal/abc123", "/u/someone", "/p/ChIJ1234567890", "/claim/tok", "/help/Hk3_p9-ZqW2xYv7mN4bT"]) {
    assert.equal(opensApp(store.components, path), true, path)
  }
  for (const path of ["/places", "/places/city/london", "/id/places/city/jakarta", "/places/area/canggu", "/id/places/area/canggu", "/partner", "/", "/standings", "/helpers", "/id/help/Hk3_p9-ZqW2xYv7mN4bT"]) {
    assert.equal(opensApp(store.components, path), false, path)
  }
})

// RM20616 helper link (Devon, 19 Dec 2026): both apps open a helper invite link (MakanDev too, for testers).
test("both apps open a helper invite link", async () => {
  const { applinks } = await GET().json()
  for (const { components } of applinks.details) assert.equal(opensApp(components, "/help/Hk3_p9-ZqW2xYv7mN4bT"), true)
})
