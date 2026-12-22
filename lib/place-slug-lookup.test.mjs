import assert from "node:assert/strict"
import test from "node:test"

import { placeIdForSlug } from "./place-slug-lookup.ts"

const INDEX = [
  { placeId: "ChIJczH3O4I40i0Rui3BYNH3WpA", slug: "indigo-9cd6d8", hash: "9cd6d8" },
  { placeId: "ChIJaaaaaaaaaaaaaaaaaaaaaaa", slug: "warung-one-abc123", hash: "abc123" },
  { placeId: "ChIJbbbbbbbbbbbbbbbbbbbbbbb", slug: "warung-two-abc123", hash: "abc123" },
]

test("a table-card slug opens its venue, even after the venue was renamed", () => {
  assert.equal(placeIdForSlug("indigo-9cd6d8", INDEX), "ChIJczH3O4I40i0Rui3BYNH3WpA")
  assert.equal(placeIdForSlug("indigo-canggu-9cd6d8", INDEX), "ChIJczH3O4I40i0Rui3BYNH3WpA")
})

test("two venues sharing a hash need the whole slug", () => {
  assert.equal(placeIdForSlug("warung-two-abc123", INDEX), "ChIJbbbbbbbbbbbbbbbbbbbbbbb")
  assert.equal(placeIdForSlug("warung-old-name-abc123", INDEX), null)
})

test("an unknown or malformed slug matches nothing", () => {
  for (const slug of ["", "indigo", "indigo-9CD6D8", "-9cd6d8", "indigo-000000", "../indigo-9cd6d8", `${"a".repeat(81)}-9cd6d8`]) {
    assert.equal(placeIdForSlug(slug, INDEX), null, slug)
  }
})
