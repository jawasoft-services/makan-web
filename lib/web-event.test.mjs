import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

const { cleanWebEvent, deviceClass } = lane().load("lib/web-event.ts")

test("a click event keeps only allowed fields that pass the character filter", () => {
  assert.deepEqual(
    cleanWebEvent({ e: "element_clicked", p: "/partner", kind: "button", label: "Send to Devon", target: "", email: "a@b.com", ip: "1.2.3.4" }),
    { e: "element_clicked", p: "/partner", kind: "button", label: "Send to Devon" },
  )
})

test("unknown events, bad paths and non-objects are dropped", () => {
  for (const raw of [null, [], "x", { e: "purchase", p: "/" }, { e: "page_view", p: "https://evil.example/" }, { e: "page_view", p: "/a?b=1" }, { e: "page_view" }]) {
    assert.equal(cleanWebEvent(raw), null, JSON.stringify(raw))
  }
})

test("a value carrying an email address or markup is dropped, not trimmed", () => {
  const out = cleanWebEvent({ e: "element_clicked", p: "/", label: "mail me@x.com", target: "<script>" })
  assert.equal(out.label, undefined)
  assert.equal(out.target, undefined)
})

test("referrer is a bare host and utm_source a short tag", () => {
  assert.deepEqual(cleanWebEvent({ e: "page_view", p: "/", ref: "l.instagram.com", utm: "ig_story" }), { e: "page_view", p: "/", ref: "l.instagram.com", utm: "ig_story" })
  const out = cleanWebEvent({ e: "page_view", p: "/", ref: "https://x.com/path", utm: "a b" })
  assert.equal(out.ref, undefined)
  assert.equal(out.utm, undefined)
})

test("device class: phones, tablets, computers; crawlers are not counted", () => {
  assert.equal(deviceClass("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148"), "phone")
  assert.equal(deviceClass("Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36"), "phone")
  assert.equal(deviceClass("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)"), "tablet")
  assert.equal(deviceClass("Mozilla/5.0 (Linux; Android 14; SM-X710) Safari/537.36"), "tablet")
  assert.equal(deviceClass("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140"), "computer")
  assert.equal(deviceClass("Mozilla/5.0 (compatible; Googlebot/2.1)"), null)
  assert.equal(deviceClass(""), null)
})
