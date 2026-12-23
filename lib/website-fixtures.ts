import 'server-only'
import { createHash } from 'node:crypto'
import type { DirectoryPlace, EatStandings, MaitredList, PlaceStats, StandingRow } from './aggregates/types'
import type { PublicMeal } from './makan-stats'
import type { ClaimVenue } from './claim-link'
import type { LinkedPlace } from './place-link'
import type { TasteInvitePreview } from './taste-invite'
import type { PublicProfileData } from './public-profile'
import type { SharedMeal } from './shared-meal'

/** Explicit local build/test lane. Never infer safety from missing credentials: ADC may exist. */
export const WEBSITE_FIXTURES = process.env.MAKAN_WEBSITE_FIXTURES === '1'
const hosting = ['VERCEL', 'K_SERVICE', 'K_REVISION', 'FIREBASE_APP_HOSTING', 'FIREBASE_APP_HOSTING_ENV']
if (WEBSITE_FIXTURES && hosting.some(key => Boolean(process.env[key]))) {
  throw new Error('Website fixtures are local-only and cannot run in a deployment environment.')
}
const state = process.env.MAKAN_WEBSITE_FIXTURE_STATE ?? 'healthy'
if (WEBSITE_FIXTURES && !['healthy', 'empty', 'unavailable', 'stale', 'maitred-vacant', 'maitred-unresolved', 'maitred-disabled', 'maitred-no-order', 'maitred-no-photo'].includes(state)) {
  throw new Error('Unknown website fixture state.')
}
export const FIXTURE_STATE = state
export const FIXTURE_SECRET = 'f'.repeat(43) // Public test token, never an app credential.
export const FIXTURE_DISH_ID = 'd_00000000000000000001'
export const FIXTURE_PLACE_ID = 'fixture_kendal_0001'
export const FIXTURE_SLUG = 'kendal-street-kitchen-f10001'
export const FIXTURE_CHECKED_AT = state === 'stale' ? '2026-09-01T12:00:00.000Z' : '2026-11-06T12:00:00.000Z'
/** 3 Dec 2026: the fixture meal that has a story card, and the public id of the invites whose host has a photo. */
export const FIXTURE_CARD_MEAL = 'fixture-card-meal'
export const FIXTURE_PHOTO_INVITE = 'hostPhoto001'
const unavailable = state === 'unavailable' || state === 'empty'
const photo = (name: string) => `/redesign/${name}.jpg`

const meals = [
  { id: 'fixture-public-meal', src: photo('prawns'), thumb: '', caption: 'Harissa prawns at Kendal Street Kitchen', mealType: 'Dinner', username: 'makan_fixture', at: '2026-11-05T18:00:00.000Z' },
  { id: 'fixture-public-meal-2', src: photo('tiramisu'), thumb: '', caption: 'Tiramisu after dinner', mealType: 'Dinner', username: 'makan_fixture', at: '2026-11-04T18:00:00.000Z' },
  { id: 'fixture-public-meal-3', src: photo('dining'), thumb: '', caption: 'An evening at the table', mealType: 'Dinner', username: 'makan_fixture', at: '2026-11-03T18:00:00.000Z' },
]
const base: DirectoryPlace = {
  placeId: FIXTURE_PLACE_ID, slug: FIXTURE_SLUG, hash: 'f10001', name: 'Kendal Street Kitchen',
  where: { city: 'London', country: 'United Kingdom' }, address: 'Kendal Street, London',
  lat: 51.514, lng: -0.166, cuisine: ['Mediterranean'], since: '2026-09-30T23:30:00.000Z', meals, indexable: true, claimed: false,
}
const places: DirectoryPlace[] = [base,
  { ...base, placeId: 'fixture_cafe_000002', slug: 'fixture-cafe-f10002', hash: 'f10002', name: 'Fixture Café', address: '', lat: 51.516, lng: -0.164, meals: [meals[1]], indexable: false, claimed: true },
]
// SEO wave 1 (13 Dec 2026): MAKAN_WEBSITE_FIXTURE_AREAS=1 adds eight made-up Canggu restaurants, six of them
// ranked, so the local lane shows an area page over its floor (lib/area-pages.ts) and a city page's best-of block.
const AREA_LANE = WEBSITE_FIXTURES && process.env.MAKAN_WEBSITE_FIXTURE_AREAS === '1'
const AREA_FIXTURES: DirectoryPlace[] = !AREA_LANE ? [] : Array.from({ length: 8 }, (_, i) => ({
  ...base, placeId: `fixture_canggu_00${i}`, slug: `fixture-warung-${i + 1}-c1000${i}`, hash: `c1000${i}`, name: `Fixture Warung ${i + 1}`,
  where: { city: 'Kuta Utara, Bali', country: 'Indonesia' }, address: 'Canggu, Bali', lat: -8.64 + i * 0.002, lng: 115.13,
  cuisine: ['Indonesian'], meals: [meals[i % 3]], indexable: true, claimed: false,
}))
places.push(...AREA_FIXTURES)
// The place page's answer card (22 Dec 2026): MAKAN_WEBSITE_FIXTURE_CARDS=1 adds one restaurant for each thing the card can say, so a
// single local server shows them all. `photo` is a public meal of the dish; `held` is a Maître d’ with that usual.
const LONG_DISH = 'Harissa prawns in tomato and chilli sauce with lemon and grilled sourdough'
const LONG_NAME = 'Warung Makan Ibu Ketut Sari Dewi Seafood & Grill Jimbaran'
const CARDS: { key: string; dish?: string; photo?: boolean; held?: boolean; noMeals?: boolean; name?: string; hash?: string }[] = !WEBSITE_FIXTURES || process.env.MAKAN_WEBSITE_FIXTURE_CARDS !== '1' ? [] : [
  { key: 'pick-photo', dish: 'Harissa prawns', photo: true }, { key: 'pick', dish: 'Harissa prawns' },
  { key: 'held-photo', dish: 'Harissa prawns', photo: true, held: true }, { key: 'held', dish: 'Harissa prawns', held: true }, { key: 'held-no-note', held: true },
  { key: 'none' }, { key: 'no-meals', noMeals: true },
  // The hash of a real written visit (lib/reviews): that venue's page has a review section too.
  { key: 'review', hash: 'f7d46b' },
  { key: 'long-photo', dish: LONG_DISH, photo: true, name: LONG_NAME }, { key: 'long', dish: LONG_DISH, name: LONG_NAME },
]
const cardPlaces: DirectoryPlace[] = CARDS.map((c, i) => ({ ...base, placeId: `fixture_card_${c.key}`, slug: `card-${c.key}-${c.hash ?? `f200${10 + i}`}`, hash: c.hash ?? `f200${10 + i}`,
  name: c.name ?? base.name, meals: c.noMeals ? [] : meals.map(m => ({ ...m, id: `${m.id}-${c.key}` })) }))
places.push(...cardPlaces)
const cardOf = (placeId: string) => CARDS[cardPlaces.findIndex(p => p.placeId === placeId)]
function withAreaStandings(rows: StandingRow[]): EatStandings {
  const areaIds = new Set(AREA_FIXTURES.map(p => p.placeId))
  const london = rows.filter(row => !areaIds.has(row.placeId))
  const bali: StandingRow[] = AREA_FIXTURES.slice(0, 6).map((p, i) => ({ placeId: p.placeId, slug: p.slug, name: p.name,
    eats: 7 - i, yeets: i, ties: 0, matchups: 7, eatRate: (7 - i) / 7, since: p.since, where: p.where, lat: p.lat, lng: p.lng,
    publicMeals: p.meals.length, recentCaptions: [], rank: null, cityRank: i + 1 }))
  return { rows: london, all: [...london, ...bali],
    cities: [{ slug: 'london', city: 'London', country: 'United Kingdom', rows: london }, { slug: 'kuta-utara-bali', city: 'Kuta Utara, Bali', country: 'Indonesia', rows: bali }],
    belowFloor: bali.length, matchups: london.length * 10 + bali.length * 7, countries: 1, computedAt: FIXTURE_CHECKED_AT }
}
/** D-036 (22 Dec 2026), made up: restaurants with a printed QR code and no public meal. The first has a Makan pick. */
export const fixturePrintVenues = [
  { placeId: 'fixture_print_london', name: 'Fixture Bistro', city: 'London', country: 'United Kingdom', address: 'Marylebone Lane, London' },
  { placeId: 'fixture_print_bali', name: 'Warung Fixture', city: 'Kuta Utara, Bali', country: 'Indonesia', address: 'Canggu, Bali' },
]
export const fixtureDirectory = (): DirectoryPlace[] => unavailable ? [] : places
export const fixturePlaceIndex = () => fixtureDirectory().map(p => ({ placeId: p.placeId, slug: p.slug, hash: p.hash, name: p.name, city: p.where?.city ?? null, indexable: p.indexable, meals: p.meals.length }))

// RM20616 A12 U3 — the Share v2 pages. `k3f9q2x7` is a full profile, `00000000` one with nothing to
// show yet; every other key is a profile that is gone (held, deleted, unknown: the page cannot tell).
// "Add me" (22 Dec 2026): `00000001` to `00000006` are a person with that many public meals.
export const FIXTURE_PROFILE_KEY = 'k3f9q2x7'
const PROFILE_MEALS = ['prawns', 'chicken-rice', 'tiramisu', 'dining', 'sushi', 'roast']
  .map((name, index) => ({ id: `fixture-profile-meal-${index + 1}`, locationName: base.name, imageURL: photo(name), placeId: base.placeId }))
export function fixturePublicProfile(key: string): PublicProfileData | null {
  if (!unavailable && /^0000000[1-6]$/.test(key)) return { key, slug: `dewi-${key}`, name: 'Dewi', handle: 'dewi', avatar: '', top3: [], recent: PROFILE_MEALS.slice(0, Number(key)) }
  if (unavailable || ![FIXTURE_PROFILE_KEY, '00000000'].includes(key)) return null
  const empty = key === '00000000'
  const profileMeal = (index: number) => ({ id: meals[index].id, locationName: base.name, imageURL: meals[index].src, placeId: base.placeId, rank: index + 1 })
  return { key, slug: `alex-${key}`, name: 'Alex', handle: 'alex', avatar: '',
    top3: empty ? [] : [profileMeal(0), profileMeal(2)], recent: empty ? [] : meals.map((_, index) => profileMeal(index)) }
}
/** The Share v2 meal page: the public fixture meal, and null for the private sentinel and unknown ids. */
export function fixtureSharedMeal(id: string): SharedMeal | null {
  if (unavailable) return null
  const meal = meals.find(m => m.id === id)
  return meal ? { id, photo: meal.src, dish: id === 'fixture-public-meal' ? 'Harissa prawns' : '', handle: meal.username, avatar: '',
    placeId: base.placeId, locationName: base.name, fallbackImage: meal.src, cardUrls: { en: null, id: null } } : null
}
export const fixturePublicMeals = (): PublicMeal[] => unavailable ? [] : meals.map(m => ({ src: m.src, alt: m.caption, caption: m.caption, locationName: base.name, mealType: m.mealType, username: m.username }))
export const fixturePlaceStats = (): PlaceStats => ({ places: unavailable ? 0 : places.length, recentMeals: unavailable ? 0 : meals.length, mealCount: unavailable ? 0 : 5700, topPlaces: unavailable ? [] : [{ name: base.name, meals: meals.length }] })
export const fixturePhoto = (placeId: string) => unavailable || !places.some(p => p.placeId === placeId) ? null : { uri: photo('dining'), author: '@ridorichard', authorUri: 'https://www.makanofficial.com/blog/kendal-street-kitchen' }

export function fixtureStandings(): EatStandings {
  const rows: StandingRow[] = unavailable ? [] : places.map((p, i) => ({ placeId: p.placeId, slug: p.slug, name: p.name,
    eats: i ? 6 : 8, yeets: i ? 4 : 2, ties: 0, matchups: 10, eatRate: i ? .6 : .8,
    since: p.since, where: p.where, lat: p.lat, lng: p.lng, publicMeals: p.meals.length,
    recentCaptions: p.meals.map(m => m.caption), rank: i + 1, cityRank: i + 1,
  }))
  // A restaurant with no meals has never been picked, so it has no row.
  const bare = rows.findIndex(row => row.placeId === 'fixture_card_no-meals')
  if (bare >= 0) rows.splice(bare, 1)
  if (AREA_LANE && rows.length) return withAreaStandings(rows)
  return { rows, all: rows, cities: rows.length ? [{ slug: 'london', city: 'London', country: 'United Kingdom', rows }] : [], belowFloor: 0, matchups: rows.length * 10, countries: rows.length ? 1 : 0, computedAt: FIXTURE_CHECKED_AT }
}
export function fixtureMaitred(): MaitredList | null {
  if (state === 'unavailable') return null
  if (CARDS.length) return { schemaVersion: 2, verifiedAt: Date.now(), status: 'ready',
    places: cardPlaces.filter(p => !cardOf(p.placeId).held).map(p => ({ placeId: p.placeId, status: 'vacant' })),
    venues: cardPlaces.filter(p => cardOf(p.placeId).held).map(p => ({ placeId: p.placeId, slug: p.slug, name: p.name, where: p.where,
      holderName: 'Alex', holderPhoto: null, photo: null, notes: { always: cardOf(p.placeId).dish ?? '', another: '', why: '', tip: '' } })) }
  const status = state === 'maitred-disabled' ? 'disabled' : 'ready'
  const places: MaitredList['places'] = state === 'maitred-vacant' || state === 'maitred-unresolved'
    ? [{ placeId: base.placeId, status: state === 'maitred-vacant' ? 'vacant' : 'unresolved' }] : []
  const venues: MaitredList['venues'] = state === 'empty' || status === 'disabled' || places.length ? [] : [{
    placeId: base.placeId, slug: base.slug, name: base.name, where: base.where,
    holderName: 'Alex', holderPhoto: null, photo: state === 'maitred-no-photo' ? null : meals[0].src,
    notes: { always: state === 'maitred-no-order' ? '' : 'Harissa prawns', another: '', why: '', tip: '' },
  }]
  return { schemaVersion: 2, verifiedAt: Date.now(), status, venues, places }
}
/**
 * RM20616 D2 (19 Dec 2026): the server's dish link for a fixture meal (dishMemberships/{mealId}), as lib/pick-photo.ts
 * reads it. The prawns meal is linked to the pick "Harissa prawns"; with maitred-no-photo no meal shows the pick.
 */
export function fixtureDishMembership(mealId: string): Record<string, unknown> | null {
  const card = cardPlaces.find(p => p.meals[0]?.id === mealId)
  if (card) return cardOf(card.placeId).photo ? { uid: 'fixture-diner', placeId: card.placeId, name: cardOf(card.placeId).dish, dishIsDrink: false } : null
  if (unavailable || state === 'maitred-no-photo' || mealId !== meals[0].id) return null
  return { uid: 'fixture-diner', placeId: base.placeId, name: 'Harissa prawns', dishIsDrink: false }
}
export function fixtureClaim(token: string): ClaimVenue | null {
  const place = fixtureDirectory().find(p => p.slug === token)
  return place ? { token, placeId: place.placeId, name: place.name, area: place.where?.city ?? '', mealCount: place.meals.length, claimed: Boolean(place.claimed), appLink: place.placeId === base.placeId } : null
}
export function fixtureLinkedPlace(placeId: string, dishId?: string): LinkedPlace | null {
  const place = fixtureDirectory().find(p => p.placeId === placeId)
  return place ? { placeId, name: place.name, publicMealCount: place.meals.length, imageUrl: place.meals[0]?.src ?? null,
    dish: dishId === FIXTURE_DISH_ID ? { dishId, name: 'Harissa prawns', publicMealCount: 1 } : null,
  } : null
}
export function fixtureMeal(id: string) {
  if (unavailable) return null
  if (id === 'fixture-private-meal') return { id, isPublic: false, caption: 'PRIVATE FIXTURE MUST NOT LEAK', imageURL: photo('prawns') }
  // 3 Dec 2026: a meal with a story card (a bundled picture standing in for one), so the lane shows a meal page whose
  // picture and link preview are a share card served by /api/photo/card (scripts/check-photo-leaks.mjs).
  if (id === FIXTURE_CARD_MEAL) return { id, isPublic: true, mealType: 'Dinner', caption: 'Sunday roast, shared as a card', imageURL: photo('roast'), shareCardUrl: photo('tiramisu'), username: 'makan_fixture', userID: 'fixture-diner', locationName: base.name, placeProviderId: base.placeId }
  const cardMeal = cardPlaces.flatMap(p => p.meals).find(m => m.id === id)
  if (cardMeal) return { ...cardMeal, isPublic: true, imageURL: cardMeal.src, userID: 'fixture-diner', locationName: base.name, placeProviderId: cardPlaces.find(p => p.meals.includes(cardMeal))?.placeId }
  const shared = PROFILE_MEALS.find(m => m.id === id)
  if (shared) return { ...shared, isPublic: true, mealType: 'Dinner', caption: '', username: 'dewi', userID: 'fixture-diner', placeProviderId: base.placeId }
  const meal = meals.find(m => m.id === id)
  return meal ? { id, isPublic: true, mealType: meal.mealType, caption: meal.caption, imageURL: meal.src, username: meal.username, userID: 'fixture-diner', locationName: base.name, placeProviderId: base.placeId } : null
}

/** Raw invite fixtures still pass through the route's real hash and terminal-state checks. */
export function fixtureTableInvite(publicId: string): Record<string, unknown> | null {
  if (unavailable) return null
  const statuses: Record<string, string> = { fixtureTable: 'active', expiredTable: 'active', revokedTable: 'revoked', fullTable___: 'full' }
  // 3 Dec 2026: an active invite whose host has a photo, served by /api/photo/x/table-host/<publicId>.
  if (publicId === FIXTURE_PHOTO_INVITE) return { consentVersion: 2, status: 'active', tokenHash: createHash('sha256').update(FIXTURE_SECRET).digest('hex'), hostDisplayName: 'Alex', hostAvatarUrl: photo('dining'), expiresAt: { toMillis: () => Date.UTC(2099, 0, 1), toDate: () => new Date(Date.UTC(2099, 0, 1)) } }
  if (!(publicId in statuses)) return null
  const date = new Date(publicId === 'expiredTable' ? '2000-01-01T00:00:00Z' : '2099-01-01T00:00:00Z')
  return { consentVersion: 2, status: statuses[publicId], tokenHash: createHash('sha256').update(FIXTURE_SECRET).digest('hex'), hostDisplayName: 'Alex', hostAvatarUrl: '', expiresAt: { toMillis: () => date.getTime(), toDate: () => date } }
}
export function fixtureTaste(publicId: string, secret: string): TasteInvitePreview {
  const empty = { hostDisplayName: '', hostAvatarUrl: '', meals: [] }
  if (state === 'unavailable') return { state: 'unavailable', ...empty }
  // 3 Dec 2026: an active link whose host has a photo, served by /api/photo/x/taste-host/<publicId>.
  if (secret === FIXTURE_SECRET && publicId === FIXTURE_PHOTO_INVITE) return { state: 'active', hostDisplayName: 'Alex', hostAvatarUrl: photo('dining'), meals: [] }
  if (secret !== FIXTURE_SECRET || !['fixtureTaste', 'expiredTaste', 'revokedTaste', 'privateTaste'].includes(publicId)) return { state: 'invalid', ...empty }
  if (publicId === 'expiredTaste') return { state: 'expired', ...empty }
  if (publicId === 'revokedTaste') return { state: 'revoked', ...empty }
  if (publicId === 'privateTaste') return { state: 'invalid', ...empty }
  return { state: 'active', hostDisplayName: 'Alex', hostAvatarUrl: '', meals: state === 'empty' ? [] : meals.map(m => ({ mealId: m.id, caption: m.caption, locationName: base.name, imageURL: m.src })) }
}
/** The host photo of a live taste fixture, as the photo route finds it: by public id, with no secret. */
export function fixtureTasteHostAvatar(publicId: string): string {
  const preview = fixtureTaste(publicId, FIXTURE_SECRET)
  return preview.state === 'active' ? preview.hostAvatarUrl : ''
}

/** The Makan pick, drawn only in the states with no Maître d’ (lib/makan-pick.ts). */
export const fixtureMakanPick = (placeId: string) => {
  const dish = placeId === base.placeId ? 'Harissa prawns' : placeId === fixturePrintVenues[0].placeId ? 'Crab linguine' : cardOf(placeId)?.dish
  return dish ? { name: dish } : undefined
}
