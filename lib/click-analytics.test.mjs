import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "../scripts/share-v2-test-lane.mjs"

const { describeClick, storeTap } = lane().load("lib/click-analytics.ts")
const plain = value => JSON.parse(JSON.stringify(value))

const PAGE = "https://www.makanofficial.com/places/bali?ref=x#top"
const el = (tagName, attrs = {}, text = "") => ({
  tagName,
  textContent: text,
  getAttribute: (name) => attrs[name] ?? null,
})

test("a button is recorded by its visible label", () => {
  assert.deepEqual(describeClick(el("BUTTON", {}, "  Send   enquiry "), PAGE), { kind: "button", label: "Send enquiry", target: "" })
})

test("an internal link records its path, never its query or fragment", () => {
  assert.deepEqual(describeClick(el("A", { href: "/places/warung-sopa?utm=1#menu" }, "Warung Sopa"), PAGE),
    { kind: "link", label: "Warung Sopa", target: "/places/warung-sopa" })
})

test("an outside link records only the host", () => {
  assert.equal(describeClick(el("A", { href: "https://apps.apple.com/app/id6756131450?pt=1" }, "App Store"), PAGE).target, "apps.apple.com")
})

test("a mailto or tel link never records the address", () => {
  const out = describeClick(el("A", { href: "mailto:someone@example.com" }, "someone@example.com"), PAGE)
  assert.equal(out.target, "mailto")
  assert.ok(!out.label.includes("@"), out.label)
})

test("a link to a person's page keeps neither their key nor their name", () => {
  for (const href of ["/u/devon", "/id/meal/abc123", "/taste/AbCd/secretkey", "/invite/xyz"]) {
    const out = describeClick(el("A", { href }, "Devon M"), PAGE)
    assert.equal(out.label, "", href)
    assert.ok(!/devon|abc123|secretkey|xyz/i.test(out.target), out.target)
  }
})

test("an explicit analytics label wins, then aria-label, and labels are cut to 64 safe characters", () => {
  assert.equal(describeClick(el("BUTTON", { "data-analytics-label": "hero cta", "aria-label": "x" }, "y"), PAGE).label, "hero cta")
  assert.equal(describeClick(el("A", { href: "/id", "aria-label": "EN / ID — Language: Indonesian" }), PAGE).label, "EN / ID Language Indonesian")
  assert.equal(describeClick(el("BUTTON", {}, "Café crème"), PAGE).label, "Cafe creme")
  assert.ok(describeClick(el("BUTTON", {}, "a".repeat(200)), PAGE).label.length <= 64)
})

test("a submit input uses its value; summaries and tabs keep their kind", () => {
  assert.deepEqual(describeClick(el("INPUT", { type: "submit", value: "Join" }), PAGE), { kind: "button", label: "Join", target: "" })
  assert.equal(describeClick(el("SUMMARY", {}, "How much does it cost?"), PAGE).kind, "summary")
  assert.equal(describeClick(el("DIV", { role: "tab" }, "Bali"), PAGE).kind, "tab")
})

test("an image-only link falls back to the image's alt text", () => {
  const badge = { ...el("A", { href: "https://apps.apple.com/app/id1" }), querySelector: () => ({ getAttribute: () => "Download on the App Store" }) }
  assert.equal(describeClick(badge, PAGE).label, "Download on the App Store")
})

// Devon, 10 Dec 2026: a press on a share or handoff page keeps no label; the page itself can name a person.
test("nothing pressed on a share or handoff page keeps its label", () => {
  for (const page of ["https://www.makanofficial.com/invite/AbC", "https://www.makanofficial.com/id/taste/a/b", "https://www.makanofficial.com/u/dewi-k3f9", "https://www.makanofficial.com/p/ChIJ1"]) {
    assert.deepEqual(describeClick(el("BUTTON", {}, "Join Dewi Lestari's table"), page), { kind: "button", label: "", target: "" }, page)
    assert.deepEqual(describeClick(el("A", { href: "/places/warung-abc123" }, "Dewi's favourite"), page), { kind: "link", label: "", target: "/places/warung-abc123" }, page)
  }
  assert.equal(describeClick(el("BUTTON", {}, "Send"), "https://www.makanofficial.com/places/warung-abc123").label, "Send")
})

test("a store link is a store tap with its platform and surface; anything else is not", () => {
  assert.deepEqual(plain(storeTap(el("A", { href: "https://apps.apple.com/app/id6756131450", "data-surface": "hero" }))), { platform: "ios", surface: "hero" })
  assert.deepEqual(plain(storeTap(el("A", { href: "https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=utm_source%3Dweb", "data-surface": "menu" }))), { platform: "android", surface: "menu" })
  assert.deepEqual(plain(storeTap(el("A", { href: "https://apps.apple.com/gb/app/id6756131450" }))), { platform: "ios", surface: "other" })
  for (const node of [el("A", { href: "/app" }), el("A", { href: "https://apps.apple.com.evil.example/app" }), el("A", { href: "makanapp://p/x" }), el("A", {}), el("BUTTON", { "data-surface": "hero" })]) {
    assert.equal(storeTap(node), null)
  }
})
