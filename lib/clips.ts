/**
 * Makan Studio app clips on the home and partner pages (show-not-tell boards, Devon, 14 Dec 2026). Each clip is an
 * MP4 with a JPEG poster of the same name in public/clips/. The Bahasa pages use the Bahasa recordings with the same
 * file names in public/clips/id/.
 */
export const CLIPS = {
  '01-Scroll-and-Crave': [468, 960],
  '04-Leaderboard': [776, 390],
  '05-Usual-card': [776, 390],
  '07-Top-pick': [468, 902],
  '14-Explore': [468, 960],
  '17-Open-restaurant': [468, 960],
  '18-Swipe-dishes': [468, 960],
  '21-Card-to-leaderboard': [776, 390],
  '26-Composer': [468, 702],
  '32-Crown': [776, 388],
  '43-Went-back-to': [776, 404],
} as const satisfies Record<string, readonly [number, number]>

export type ClipName = keyof typeof CLIPS

// Clips with no words in them have no Bahasa recording; both languages use the English file.
const NO_WORDS: ReadonlySet<ClipName> = new Set(['32-Crown'])

/** The clip's video and poster for a locale, and its size in pixels. */
export function clip(locale: string, name: ClipName) {
  const base = locale === 'id' && !NO_WORDS.has(name) ? `/clips/id/${name}` : `/clips/${name}`
  const [width, height] = CLIPS[name]
  return { src: `${base}.mp4`, poster: `${base}.jpg`, width, height }
}

/**
 * Meal photos that play inside the home page's clips (Devon, 14 Dec 2026: each meal photo once per page). The home's
 * saved-meals grid skips these so no photo shows twice. Update this list when a clip is re-rendered with other meals.
 */
export const HOME_CLIP_PHOTOS: ReadonlySet<string> = new Set([
  // 17 hero: Kendal Street Kitchen
  '3mFSCNvcHvd3aHIDoY5M', 'NA1j4IZfcfpios5HdAA3', 'W5OfURR3c7KtINLh3zKk', 'T3FeU020zNbpp0FxZaZ9', 'IeGFxFGYhyRd1OPiKJ9H',
  // 26 composer, 43 went back to
  '1zZTjwkVn9Wg7jYgehMH', 'UTh31LTXNGrZC3CFCPhi', 'VAJ9tgEZJjlh0Pkdyq0P', 'WISSWFmnMeMYjXJRmJJh',
  // 01 feed
  'PSpqs2D9YWbUYfqv03OU', '7qz9iThfjcxZtKbuNKYQ', 'kIPyeXDkmUf8tKJyjM4M', 'H69ZNhAGuAK1DWtY3RcH', 'tWYYW5NrvWJBMnD6Co8m', '6ZEl0uA6j0gIAuSUnB22',
  // 07 Eat or Yeet
  'j7kCnwQXvf4MReyYjfiU', 'pHXX2GZ0cC7jm3HyxjZu', 'YldCWadX2IqfwimEd9mv', 'klY6GnY6KqZwECQEF1EH', '3CCSPznIg3RPbFCf3xoH', 'vkxbsbLF77lZY0RrDBhz',
  // 14 map, near you
  'rXmUe7A5ZU2YyX43aBIH', 'b3QPdzbbX3RYsX2FwhaZ', 'Q98Q65uXW9xs5jXOoRYy',
])
