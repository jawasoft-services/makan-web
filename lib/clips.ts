/**
 * Makan Studio app clips on the home and partner pages (show-not-tell boards, Devon, 14 Dec 2026). Each clip is an
 * MP4 with a JPEG poster of the same name in public/clips/. The Bahasa pages use the Bahasa recordings with the same
 * file names in public/clips/id/.
 */
export const CLIPS = {
  '01-Feed': [468, 1020],
  '01-Scroll-and-Crave': [468, 960],
  '04-Leaderboard': [776, 390],
  '04-Regulars-climb': [776, 390],
  '05-Usual-card': [776, 390],
  '07-Eat-or-Yeet': [468, 1020],
  '14-Explore': [468, 960],
  '14-World-map': [468, 1020],
  '17-Devon-pick': [468, 960],
  '18-Swipe-dishes': [468, 960],
  '26-Post-meal': [468, 744],
  '32-Crown': [776, 388],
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

/** A still frame from Makan Studio (no video), per locale like the clips. */
const STILLS = { '21-Card': [776, 282] } as const satisfies Record<string, readonly [number, number]>

export function still(locale: string, name: keyof typeof STILLS) {
  const [width, height] = STILLS[name]
  return { src: `${locale === 'id' ? '/clips/id' : '/clips'}/${name}.jpg`, width, height }
}

/**
 * Meal photos that play inside the home page's clips (Devon, 14 Dec 2026: each meal photo once per page). The home's
 * saved-meals grid skips these so no photo shows twice. Update this list when a clip is re-rendered with other meals.
 */
export const HOME_CLIP_PHOTOS: ReadonlySet<string> = new Set([
  // 17 hero (Devon's pick, 16 Dec 2026): Kendal Street Kitchen's harissa prawns (3mFSCNvcHvd3aHIDoY5M, also How it
  // works' one dish) and seafood risotto, the NEAR YOU tray, and one meal per real venue pinned on the map
  // (analysis/website-positioning-20261215/hero-ksk/venues/pins.json; pins whose meal another clip shows are listed there)
  '3mFSCNvcHvd3aHIDoY5M', 'IeGFxFGYhyRd1OPiKJ9H', 'b3QPdzbbX3RYsX2FwhaZ', 'Q98Q65uXW9xs5jXOoRYy',
  'GVnFKDDfZ6YBmZ7qlh3Y', 'cIRynpuM9Ummopogjjq1', '1lCP7NQt8zFrBnLiMox3', 'z6YCa9clpD2R8NCvBvH3',
  'SlavSsAYZMWq83YOyJCP', 'VAJ9tgEZJjlh0Pkdyq0P', 'HfhSkJat8lfSnsO41Kgk', 'kNOupBAljoj1lU0w3liT',
  'KufDhRmTKoafN64UvoEr', 'PEbpJeaNYgCUPX9nNzzR', 'C4NXAFPlLFkWE9OV5BHF', 'NGH2uDDTBr15Z1bv8qpu',
  '93eRzv95g8jjpPaPK8i6', 'lXi1Lvs3ptKtKPSDwQuF', 'HhswIMrWbmAlUSt2tJMH', 'pu443pRZjeKDUwJrxAgC',
  'vcv9qBZduNdnsBi0xi6y',
  // and KSK's page below the card (16 Dec 2026): its recent meals, newest first
  'NA1j4IZfcfpios5HdAA3', 'W5OfURR3c7KtINLh3zKk', 'tDUcMEpBwpKV78D2DLYY', 'QES4G3MP15KcrCBvfpT0',
  // 26 posting a meal (16 Dec 2026): the camera roll and the Add a place list
  // (analysis/website-positioning-20261215/composer-anim/frames.cjs)
  '3Dt9VyzUHQ3INvVNONrz', 'uS9xvMZbozxWIR5Us4xd', 'Y96iP8QqGLqoAipAdtMF', '5zfaycAdlpL296K7wgJW', 'dMz9pK5Udnw9nuuS5yf5',
  'WISSWFmnMeMYjXJRmJJh', 'nzdvwxoQjwg8skIPyj3X', 'C8pJY39KDWnAK4ejddjj', 'mI0EU1DIYmaSCuIaH8ft', 'UE9Y9KcVt1m8QLNgFzCh',
  // 01 feed (16 Dec 2026, analysis/website-positioning-20261215/trio/feed.cjs)
  'xsDUJTOOkqhbiBfCcHMR', '0HwL55xc4u7ajeNENgBV', 'zVuw2nZJv4nyd1VkeaqM', 'Vmq0HP2mZZ5THMWh0kEb', 'HhRmEenyL7lae7RYWpcf', '0C8ceVVtx8I6IPj4C2dJ',
  // 07 Eat or Yeet
  'j7kCnwQXvf4MReyYjfiU', 'pHXX2GZ0cC7jm3HyxjZu', 'YldCWadX2IqfwimEd9mv', 'klY6GnY6KqZwECQEF1EH', '3CCSPznIg3RPbFCf3xoH', 'vkxbsbLF77lZY0RrDBhz',
])
