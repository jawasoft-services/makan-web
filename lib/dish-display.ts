/**
 * RM20616 Q3 (Devon, 19 Dec 2026, "Yes, all-caps only"): a dish name typed all in capitals is drawn in title case where
 * the Maitre d' pick is shared (the venue link preview here; the app's crown share in munchies-rn utils/dishDisplay.ts,
 * kept the same). A name with any lower-case letter is drawn exactly as stored, so "BBQ ribs" and "iPhone toast" keep
 * their capitals. The stored name never changes. An apostrophe does not start a word ("CHEF'S" is "Chef's"), and a
 * number does not either ("2ND" is "2nd").
 */
const LETTER = /\p{L}/u
const LOWER = /\p{Ll}/u
/** A word starts after one of these (or at the start). */
const WORD_START = /[\s([{/"“‘\-–]/u

export function displayDishName(name: string): string {
  const letters = Array.from(name).filter((c) => LETTER.test(c))
  if (letters.length < 2 || letters.some((c) => LOWER.test(c))) return name
  let atStart = true
  let out = ""
  for (const c of Array.from(name.toLocaleLowerCase())) {
    if (LETTER.test(c)) {
      out += atStart ? c.toLocaleUpperCase() : c
      atStart = false
    } else {
      out += c
      atStart = WORD_START.test(c) ? true : atStart && !/\p{N}/u.test(c)
    }
  }
  return out
}

/**
 * The Maitre d' pick a venue's link preview may print (RM20616 Q2, Devon, 19 Dec 2026: "Every venue link"): the published
 * usual of a held seat, the same one the venue page shows under "What to order", drawn with `displayDishName`. Null when
 * the seat is not held, has no usual, or the list could not be read: the preview is then today's card.
 */
export function sharedPick(state: { status: string; venue?: { notes: { always: string } } }): string | null {
  if (state.status !== "held" || !state.venue) return null
  const dish = state.venue.notes.always.trim()
  return dish ? displayDishName(dish) : null
}
