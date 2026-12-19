import assert from "node:assert/strict"
import test from "node:test"

import { displayDishName, sharedPick } from "./dish-display.ts"

test("a dish typed all in capitals is drawn in title case", () => {
  const cases = [
    ["SAKE (SALMON)", "Sake (Salmon)"],
    ["NASI GORENG", "Nasi Goreng"],
    ["CHEF'S SPECIAL", "Chef's Special"],
    ["CHEF’S SPECIAL", "Chef’s Special"],
    ["AYAM-BAKAR", "Ayam-Bakar"],
    ["MIE/BIHUN", "Mie/Bihun"],
    ["\"KING\" PRAWN", "\"King\" Prawn"],
    ["ÉCLAIR AU CHOCOLAT", "Éclair Au Chocolat"],
    ["2ND HELPING", "2nd Helping"],
  ]
  for (const [stored, shown] of cases) assert.equal(displayDishName(stored), shown, stored)
})

test("any lower-case letter: drawn exactly as stored", () => {
  for (const stored of ["Nasi campur ayam betutu", "iPhone toast", "BBQ ribs", "sate lilit", "Mie Goreng XL"]) assert.equal(displayDishName(stored), stored)
})

test("fewer than two letters: unchanged", () => {
  for (const stored of ["", "A", "B 2", "123", "🍜"]) assert.equal(displayDishName(stored), stored)
})

test("the preview prints the pick of a held seat only, in display case", () => {
  const held = (always) => ({ status: "held", venue: { notes: { always } } })
  assert.equal(sharedPick(held("SAKE (SALMON)")), "Sake (Salmon)")
  assert.equal(sharedPick(held("  Babi guling ")), "Babi guling")
  assert.equal(sharedPick(held("")), null)
  assert.equal(sharedPick(held("   ")), null)
  for (const status of ["vacant", "unresolved", "unavailable", "disabled"]) assert.equal(sharedPick({ status }), null)
})
