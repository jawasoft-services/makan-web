import assert from "node:assert/strict"
import test from "node:test"

import { isHandoffPath, redactAnalyticsUrl, shareLinkKind } from "./analytics-url.ts"

const ID = "AbCdEfGhIjKl"
const KEY = "k".repeat(43)

test("a taste-match key never leaves the page, in either locale", () => {
  for (const prefix of ["/taste", "/id/taste"]) {
    const out = redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/${ID}/${KEY}?utm=1`)
    assert.ok(!out.includes(KEY) && !out.includes(ID), out)
    assert.equal(new URL(out).pathname, `${prefix}/redacted/redacted`)
  }
})

test("claim and invite secrets, query fields and fragments never leave analytics URLs", () => {
  assert.equal(redactAnalyticsUrl(`https://www.makanofficial.com/invite/${ID}?s=${KEY}#s=${KEY}`), `https://www.makanofficial.com/invite/redacted`)
  assert.equal(redactAnalyticsUrl("https://www.makanofficial.com/app?email=private#secret"), "https://www.makanofficial.com/app")
})

test("claim tokens are redacted in both languages", () => {
  for (const locale of ["", "/id"]) assert.equal(redactAnalyticsUrl(`https://www.makanofficial.com${locale}/claim/${KEY}?email=private#secret`), `https://www.makanofficial.com${locale}/claim/redacted`)
})

// RM20616 A12 U3 — a public profile's address holds a person's handle and their permanent key.
test("a person's profile address never leaves the page for analytics, in either locale", () => {
  for (const prefix of ["/u", "/id/u"]) {
    const out = redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/dewi-lestari-k3f9q2x7?src=share`)
    assert.ok(!out.includes("dewi") && !out.includes("k3f9q2x7"), out)
    assert.equal(new URL(out).pathname, `${prefix}/redacted`)
  }
  // Addresses that only start alike are left alone.
  assert.equal(redactAnalyticsUrl("https://www.makanofficial.com/uli-marylebone"), "https://www.makanofficial.com/uli-marylebone")
})

// RM20616 A12 U3 review, Low 8 — a meal id is public, but it resolves to a person's handle.
test("a meal's address never leaves the page for analytics, in either locale", () => {
  for (const prefix of ["/meal", "/id/meal"]) {
    const out = redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/AbCdEf123456?src=share`)
    assert.ok(!out.includes("AbCdEf123456"), out)
    assert.equal(new URL(out).pathname, `${prefix}/redacted`)
  }
  assert.equal(redactAnalyticsUrl("https://www.makanofficial.com/mealtime"), "https://www.makanofficial.com/mealtime")
})

test("the meal short link /m/ is redacted like /meal/", () => {
  for (const prefix of ["/m", "/id/m"]) assert.equal(redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/AbCdEf123456?src=share`), `https://www.makanofficial.com${prefix}/redacted`)
  assert.equal(redactAnalyticsUrl("https://www.makanofficial.com/manifesto"), "https://www.makanofficial.com/manifesto")
})

// RM20616 helper link — a helper invite's token is a bearer token in the path.
test("a helper invite token never leaves the page for analytics, and Google never runs there", () => {
  const token = "Hk3_p9-ZqW2xYv7mN4bT"
  for (const prefix of ["/help", "/id/help"]) {
    const out = redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/${token}?x=1#y`)
    assert.ok(!out.includes(token), out)
    assert.equal(new URL(out).pathname, `${prefix}/redacted`)
    assert.equal(isHandoffPath(`${prefix}/${token}`), true)
  }
  assert.equal(redactAnalyticsUrl("https://www.makanofficial.com/helpers"), "https://www.makanofficial.com/helpers")
  assert.equal(isHandoffPath("/helpers"), false)
})

// Google stays off these exactly as before (Devon, 10 Dec 2026); only our own count runs there.
test("the share and handoff routes Google never runs on, in both languages", () => {
  for (const segment of ["invite", "taste", "claim", "u", "m", "p"]) {
    for (const prefix of ["", "/id"]) {
      assert.equal(isHandoffPath(`${prefix}/${segment}/x`), true, `${prefix}/${segment}`)
      assert.equal(isHandoffPath(`${prefix}/${segment}`), true, `${prefix}/${segment}`)
    }
  }
  for (const path of ["/", "/id", "/partner", "/places/warung-abc123", "/meal/AbCdEf123", "/r/warung", "/uli-marylebone", "/press", "/privacy-policy", "/manifesto"]) {
    assert.equal(isHandoffPath(path), false, path)
  }
})

test("a shared link's kind comes from its address; a restaurant page counts only with the app's src= tag", () => {
  const cases = [
    ["/invite/AbC", undefined, "invite"], ["/id/invite/AbC", undefined, "invite"], ["/taste/a/b", undefined, "taste"],
    ["/claim/tok", undefined, "claim"], ["/u/dewi-k3f9", "share", "profile"], ["/m/AbC", undefined, "meal"], ["/meal/AbC", undefined, "meal"],
    ["/p/ChIJ1", undefined, "place"], ["/p/ChIJ1/d_0123", undefined, "dish"], ["/r/warung", undefined, "table_card"],
    ["/places/warung-abc123", "share", "place"], ["/places/warung-abc123", "crown", "place"], ["/id/places/warung-abc123", "table", "table_card"],
    ["/places/warung-abc123", undefined, null], ["/places/city/bali", "share", null], ["/places", "share", null],
    ["/invite", undefined, null], ["/", "share", null], ["/id", undefined, null], ["/partner", "share", null], ["/story/x", "share", null],
  ]
  for (const [path, source, kind] of cases) assert.equal(shareLinkKind(path, source), kind, `${path} ${source}`)
})
