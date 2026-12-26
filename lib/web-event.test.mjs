import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

const { cleanWebEvent, deviceClass, linkSource, EVENT_NAMES } = lane().load("lib/web-event.ts")
const plain = value => JSON.parse(JSON.stringify(value))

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

// Devon, 10 Dec 2026: one snake_case naming scheme, shared with the app.
test("the renamed events are accepted and the old Title Case names (and their old keys) are refused", () => {
  const names = ["page_view", "store_cta_clicked", "homepage_section_viewed", "language_changed", "android_waitlist_joined",
    "maitred_demo_step_selected", "place_link_open_clicked", "place_link_get_app_clicked", "claim_link_get_app_clicked",
    "table_invite_open_app_clicked", "element_clicked", "share_landing_viewed", "app_redirect_opened", "partner_form_submitted", "contact_form_submitted", "page_speed"]
  assert.deepEqual(plain(EVENT_NAMES), names)
  for (const e of names) assert.deepEqual(plain(cleanWebEvent({ e, p: "/" })), { e, p: "/" }, e)
  for (const e of ["App Store CTA Clicked", "Store CTA Clicked", "Element Clicked", "app_store_cta_clicked", "google_play_cta_clicked", "maitre_d_demo_step_selected"]) {
    assert.equal(cleanWebEvent({ e, p: "/" }), null, e)
  }
})

test("fixed-choice fields keep only a listed value: platform, source, link kind, outcome and device", () => {
  assert.deepEqual(plain(cleanWebEvent({ e: "store_cta_clicked", p: "/", platform: "android", surface: "hero", locale: "id", source: "qr" })),
    { e: "store_cta_clicked", p: "/", platform: "android", surface: "hero", locale: "id", source: "qr" })
  assert.deepEqual(plain(cleanWebEvent({ e: "share_landing_viewed", p: "/meal/redacted", link_kind: "table_card", source: "table", device: "tablet" })),
    { e: "share_landing_viewed", p: "/meal/redacted", link_kind: "table_card", source: "table", device: "tablet" })
  assert.deepEqual(plain(cleanWebEvent({ e: "partner_form_submitted", p: "/partner", outcome: "error" })), { e: "partner_form_submitted", p: "/partner", outcome: "error" })
  const junk = cleanWebEvent({ e: "app_redirect_opened", p: "/app", platform: "windows", source: "newsletter", link_kind: "person", outcome: "Dewi wrote hi", device: "tv" })
  assert.deepEqual(plain(junk), { e: "app_redirect_opened", p: "/app" })
  for (const outcome of ["success ", "SUCCESS", "a@b.com", 1]) assert.equal(cleanWebEvent({ e: "contact_form_submitted", p: "/contact", outcome }).outcome, undefined)
})

test("the src= tag: only the app's own values, exactly as sent", () => {
  for (const src of ["share", "place", "table", "crown", "email", "whatsapp", "qr", "invite"]) assert.equal(linkSource(`?src=${src}&uid=1`), src)
  for (const search of ["", "?src=", "?src=Share", "?src=share%20", "?src=evil", "?source=share", "?src=https%3A%2F%2Fx.example"]) assert.equal(linkSource(search), undefined, search)
})

test("page_speed keeps only its five numbers; text in a number field is dropped", () => {
  assert.deepEqual(plain(cleanWebEvent({ e: "page_speed", p: "/places/x", device: "phone", lcp: 2651, fcp: 1203, ttfb: 413, inp: 96, cls: 0.046, ip: "1.2.3.4" })),
    { e: "page_speed", p: "/places/x", lcp: 2651, fcp: 1203, ttfb: 413, inp: 96, cls: 0.046, device: "phone" })
  assert.equal(cleanWebEvent({ e: "page_speed", p: "/", lcp: "me@x.com" }).lcp, undefined)
})
