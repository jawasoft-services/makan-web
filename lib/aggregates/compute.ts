import { Timestamp, type Firestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getPlaceSeed, getPlaceWhere, hasSeededWhere, isFoodVenue, placeLabel } from '@/lib/place-city'
import { readPublicVenues, excludesPublicVenue, type PublicVenue } from '@/lib/public-venues'
import { isPublicMeal, PUBLIC_MEAL_FIELDS } from '@/lib/public-meal'
import { isCleanCaption } from '@/lib/captions'
import { judgeAuthors } from './place-authors'
import { pickPageMeals } from './page-meals'
import { photoAllowed } from '@/lib/dish-wall'
import type { AuthorVerdict } from '@/lib/profile-visibility'
import { placeSlug, shortHash, slugify } from '@/lib/slug'
import { venueName } from '@/lib/venue-name'
import {
  CITY_FLOOR,
  EVIDENCE_FLOOR,
  FALLBACK_PLACE_STATS,
  INDEX_MIN_MEALS,
  PLACE_PAGE_MEALS,
  MIN_CITY_ROWS,
  TOP_PLACES,
  type CityStanding,
  type DirectoryPlace,
  type EatStandings,
  type PlaceIndexEntry,
  type PlaceStats,
  type StandingRow,
} from './types'

/**
 * The full-collection scans, run only by the aggregate cron, once an hour.
 * The cron reads `meals` once (readCronMeals) and hands the same documents to
 * all three computations. Nothing here is cached: the caller decides where the
 * result lives.
 *
 * One Eat or Yeet comparison is one person choosing between two of their OWN
 * saved meals. When both meals are tagged to a restaurant and the restaurants
 * differ, the winner's restaurant gets an Eat and the loser's a Yeet (a tie
 * gives both a tie). Same-restaurant comparisons prove nothing about the place
 * and are skipped. Only totals ever leave: no user, no meal, no individual pick
 * is exposed. Public captions are the only user text, and only clean ones.
 *
 * The Eat, Yeet and tie totals come from the app's own server aggregate
 * (RM19117, `eatEvidenceAggregateState/{placeId}`), which the app's comparison
 * function keeps current and which holds the replayed pre-August history. The
 * legacy `rankingComparisons` collection stopped receiving picks on
 * 7 Aug 2026, so it must not be counted here.
 */

const RECENT_CAPTIONS = 3
/**
 * How far down a place's meals their authors are judged: its sixty newest, as before the six-photo cap. The page
 * takes the first six that may appear (PLACE_PAGE_MEALS); the rest of the window keeps `publicMealCount` as
 * truthful as it was (it leaves out meals by authors judged hidden) and lets a place whose six newest are all
 * drinks or pork still have one photo to stand for it (`cover`).
 */
const JUDGED_MEALS = 60
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

// The app's Makan Picks order (functions/eatEvidence/domain.js
// compareRankingCandidates): Eat rate compared exactly by cross-multiplying,
// then more matchups, then more Eats, then the earlier first meal.
const byEatRate = (x: StandingRow, y: StandingRow) =>
  y.eats * x.matchups - x.eats * y.matchups ||
  y.matchups - x.matchups ||
  y.eats - x.eats ||
  (x.since ?? '').localeCompare(y.since ?? '')

/**
 * Every meal with every field the three computations use (DIRECTORY_MEAL_FIELDS holds the standings' and the
 * statistics' fields too), so one hourly read serves all three. Their output is the same as with their own reads.
 */
export async function readCronMeals(db: Firestore): Promise<QueryDocumentSnapshot[]> {
  return (await db.collection('meals').select(...DIRECTORY_MEAL_FIELDS).get()).docs
}

export async function computeEatStandings(db: Firestore, meals?: QueryDocumentSnapshot[]): Promise<EatStandings> {
  const [mealDocs, evidenceSnap] = await Promise.all([
    meals ?? db.collection('meals').select('placeProviderId', 'locationName', 'createdAt', 'caption', ...PUBLIC_MEAL_FIELDS).get().then(snap => snap.docs),
    db.collection('eatEvidenceAggregateState').select('eat', 'yeet', 'tie').get(),
  ])

  // Per-place name votes, first-meal date, public meals and captions.
  const nameVotes = new Map<string, Map<string, number>>()
  const firstMeal = new Map<string, number>()
  const publicMeals = new Map<string, number>()
  const captions = new Map<string, { at: number; caption: string }[]>()
  for (const doc of mealDocs) {
    const d = doc.data()
    const id = str(d.placeProviderId)
    if (!id) continue
    const name = str(d.locationName)
    if (name) {
      const votes = nameVotes.get(id) ?? new Map<string, number>()
      votes.set(name, (votes.get(name) ?? 0) + 1)
      nameVotes.set(id, votes)
    }
    const at = toMillis(d.createdAt)
    if (at && (!firstMeal.has(id) || at < (firstMeal.get(id) as number))) firstMeal.set(id, at)
    const isPublic = isPublicMeal(d)
    if (isPublic) {
      publicMeals.set(id, (publicMeals.get(id) ?? 0) + 1)
      const caption = str(d.caption)
      if (caption && isCleanCaption(caption)) {
        const list = captions.get(id) ?? []
        list.push({ at: at ?? 0, caption })
        captions.set(id, list)
      }
    }
  }

  // Every applied comparison adds one result to each of its two restaurants,
  // so the number of comparisons is half the sum of all per-place results.
  // Places whose evidence was later withdrawn sit at zero and are skipped.
  const tally = new Map<string, { eats: number; yeets: number; ties: number }>()
  let results = 0
  for (const doc of evidenceSnap.docs) {
    const d = doc.data()
    const t = { eats: wholeCount(d.eat), yeets: wholeCount(d.yeet), ties: wholeCount(d.tie) }
    const n = t.eats + t.yeets + t.ties
    if (!n) continue
    tally.set(doc.id, t)
    results += n
  }
  const matchups = Math.round(results / 2)

  // Canonical display names where the app has them; the most-used tag otherwise.
  const ids = [...tally.keys()]
  const canonical = new Map<string, string>()
  const coordinates = new Map<string, { lat: number | null; lng: number | null }>()
  const excluded = new Set<string>()
  for (let i = 0; i < ids.length; i += 100) {
    const docs = await db.getAll(...ids.slice(i, i + 100).map((id) => db.collection('restaurants').doc(id)), { fieldMask: ['displayName', 'locationName', 'latitude', 'longitude', 'state', 'isTestVenue', 'canonicalPlaceId', 'replacedByCanonicalPlaceId'] })
    for (const d of docs) {
      if (!d.exists) continue
      const v = d.data() ?? {}
      if (excludesPublicVenue(v, d.id)) { excluded.add(d.id); continue }
      const name = str(v.displayName) || str(v.locationName)
      if (name) canonical.set(d.id, name)
      coordinates.set(d.id, { lat: typeof v.latitude === 'number' && Number.isFinite(v.latitude) && Math.abs(v.latitude) <= 90 ? v.latitude : null, lng: typeof v.longitude === 'number' && Number.isFinite(v.longitude) && Math.abs(v.longitude) <= 180 ? v.longitude : null })
    }
  }

  const all: StandingRow[] = ids.filter(id => !excluded.has(id)).map((id) => {
    const t = tally.get(id) as { eats: number; yeets: number; ties: number }
    const n = t.eats + t.yeets + t.ties
    const since = firstMeal.get(id)
    const name = venueName(canonical.get(id) || topVote(nameVotes.get(id)) || '') || 'Unnamed place'
    const recent = (captions.get(id) ?? []).sort((x, y) => y.at - x.at)
    const seen = new Set<string>()
    const recentCaptions: string[] = []
    for (const r of recent) {
      const key = r.caption.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      recentCaptions.push(r.caption)
      if (recentCaptions.length >= RECENT_CAPTIONS) break
    }
    return {
      placeId: id,
      slug: placeSlug(name, id),
      name,
      eats: t.eats,
      yeets: t.yeets,
      ties: t.ties,
      matchups: n,
      eatRate: n ? t.eats / n : 0,
      since: since ? new Date(since).toISOString() : null,
      where: null,
      lat: getPlaceSeed(id)?.lat ?? coordinates.get(id)?.lat ?? null,
      lng: getPlaceSeed(id)?.lng ?? coordinates.get(id)?.lng ?? null,
      publicMeals: publicMeals.get(id) ?? 0,
      recentCaptions,
      rank: null,
      cityRank: null,
    }
  })
  // Locate every place that is either already known (free) or big enough
  // to earn a paid lookup; tiny unseeded places stay unlocated.
  const locate = all.filter((r) => hasSeededWhere(r.placeId) || r.matchups >= CITY_FLOOR).map((r) => r.placeId)
  const where = await getPlaceWhere(locate)
  for (const r of all) r.where = where.get(r.placeId) ?? null

  return assembleEatStandings(all, matchups, new Date().toISOString())
}

/** Rebuild every ranking view after visibility filtering without mutating a cached snapshot. */
export function assembleEatStandings(candidates: StandingRow[], matchups: number, computedAt: string): EatStandings {
  const all = candidates.filter(row => row.matchups > 0).map(row => ({ ...row, rank: null, cityRank: null } as StandingRow)).sort(byEatRate)
  // Ranked by Eat rate, as the app ranks Makan Picks (Devon, 31 Oct 2026).
  const rows = all.filter((r) => r.matchups >= EVIDENCE_FLOOR)
  rows.forEach((r, i) => (r.rank = i + 1))

  // City pages: the same ranking inside one city, from the city floor.
  const cityMap = new Map<string, CityStanding>()
  for (const r of all) {
    if (!r.where || r.matchups < CITY_FLOOR) continue
    const slug = slugify(r.where.city)
    const c: CityStanding = cityMap.get(slug) ?? { slug, city: r.where.city, country: r.where.country, rows: [] }
    c.rows.push(r)
    cityMap.set(slug, c)
  }
  const cities = [...cityMap.values()]
    .filter((c) => c.rows.length >= MIN_CITY_ROWS)
    .sort((x, y) => y.rows.length - x.rows.length || x.city.localeCompare(y.city))
  for (const c of cities) c.rows.forEach((r, i) => (r.cityRank = i + 1))

  const countries = new Set(rows.map((r) => r.where?.country).filter(Boolean)).size

  // The supplied total counts distinct comparisons. A filtered set of venue
  // endpoints cannot reconstruct it, so retain the recorded evidence total.
  return { rows, all, cities, belowFloor: all.length - rows.length, matchups, countries, computedAt }
}

/**
 * Every restaurant with public meals, as the app's place screen shows it.
 * Only meals marked public and not moderated away, with a photo; only
 * places Google types as somewhere people eat; handles only where the
 * account chose one; captions only when clean.
 */
const DIRECTORY_MEAL_FIELDS = ['placeProviderId', 'locationName', 'createdAt', 'isPublic', 'moderationStatus', 'imageURL', 'thumbnailUrl', 'caption', 'mealType', 'userID', 'uid', 'userName', ...PUBLIC_MEAL_FIELDS]

export async function computePlaceDirectory(db: Firestore, include: string[] = [], sources: { meals?: QueryDocumentSnapshot[]; venues?: PublicVenue[] } = {}): Promise<DirectoryPlace[]> {
  const [docs, venues] = await Promise.all([sources.meals ?? readCronMeals(db), sources.venues ?? readPublicVenues(db)])
  return projectPlaceDirectory(db, docs, [...new Set([...include, ...venues.filter(v => v.publicMealCount > 0).map(v => v.placeId)])])
}

/** Recover one verified holder's missing venue without scanning other venues or private meals. */
export async function computePlaceDirectoryForPlace(db: Firestore, placeId: string): Promise<DirectoryPlace> {
  const snap = await db.collection('meals').where('placeProviderId', '==', placeId).where('isPublic', '==', true)
    .select(...DIRECTORY_MEAL_FIELDS).get()
  const [place] = await projectPlaceDirectory(db, snap.docs, [placeId])
  if (!place) throw new Error('Restaurant is not publicly eligible.')
  return place
}

async function projectPlaceDirectory(db: Firestore, docs: QueryDocumentSnapshot[], include: string[]): Promise<DirectoryPlace[]> {
  // Restaurants that must have a page whatever their meals (a current
  // Maître d'): they are real venues in the app, so the food-type check and
  // the one-public-meal floor do not apply to them.
  const extra = new Set(include)
  type Raw = { id: string; src: string; thumb: string; caption: string; mealType: string; uid: string; legacyName: string; at: number }
  const byPlace = new Map<string, { name: Map<string, number>; first: number; publicMealCount: number; meals: Raw[] }>()
  for (const doc of docs) {
    const d = doc.data()
    const placeId = str(d.placeProviderId)
    if (!placeId) continue
    const entry: { name: Map<string, number>; first: number; publicMealCount: number; meals: Raw[] } = byPlace.get(placeId) ?? { name: new Map<string, number>(), first: Infinity, publicMealCount: 0, meals: [] }
    const name = str(d.locationName)
    if (name) entry.name.set(name, (entry.name.get(name) ?? 0) + 1)
    const at = toMillis(d.createdAt) ?? 0
    if (at && at < entry.first) entry.first = at
    const isPublic = isPublicMeal(d)
    if (isPublic) entry.publicMealCount += 1
    const src = str(d.imageURL)
    if (isPublic && src.startsWith('https://firebasestorage.googleapis.com/')) {
      const thumb = str(d.thumbnailUrl)
      entry.meals.push({
        id: doc.id,
        src,
        thumb: thumb.startsWith('https://firebasestorage.googleapis.com/') ? thumb : '',
        caption: str(d.caption),
        mealType: str(d.mealType),
        uid: str(d.userID) || str(d.uid),
        legacyName: str(d.userName),
        at,
      })
    }
    byPlace.set(placeId, entry)
  }

  for (const id of extra) if (!byPlace.has(id)) byPlace.set(id, { name: new Map<string, number>(), first: Infinity, publicMealCount: 0, meals: [] })
  let candidates = [...byPlace.entries()].filter(([id, e]) => extra.has(id) || (e.meals.length && isFoodVenue(getPlaceSeed(id)?.types)))

  const canonical = new Map<string, { name: string; cuisine: string[]; claimed: boolean; lat: number | null; lng: number | null }>()
  const excludedIds = new Set<string>()
  const refs = candidates.map(([id]) => db.collection('restaurants').doc(id))
  for (let i = 0; i < refs.length; i += 100) {
    const docs = await db.getAll(...refs.slice(i, i + 100), { fieldMask: ['displayName', 'locationName', 'cuisine', 'claimed', 'latitude', 'longitude', 'state', 'isTestVenue', 'canonicalPlaceId', 'replacedByCanonicalPlaceId'] })
    for (const d of docs) {
      if (!d.exists) continue
      const data = d.data() ?? {}
      if (excludesPublicVenue(data, d.id)) { excludedIds.add(d.id); continue }
      const cats = (data.cuisine?.categories ?? []) as { label?: string }[]
      canonical.set(d.id, {
        name: str(data.displayName) || str(data.locationName),
        cuisine: cats.map((c) => str(c.label)).filter(Boolean),
        claimed: data.claimed === true,
        lat: typeof data.latitude === 'number' ? data.latitude : null,
        lng: typeof data.longitude === 'number' ? data.longitude : null,
      })
    }
  }
  candidates = candidates.filter(([id]) => !excludedIds.has(id))
  // Unseeded extras: the month-cached city lookup the standings already use.
  const lookedUp = await getPlaceWhere(candidates.filter(([id]) => extra.has(id) && !getPlaceSeed(id)).map(([id]) => id))

  for (const [, entry] of candidates) entry.meals.sort((x, y) => y.at - x.at)
  // Security audit, 30 Nov 2026: each page lists only meals whose authors may appear on a public page,
  // and names an author only with a public profile and venue visibility on (./place-authors.ts). Authors
  // are judged in rounds: those in each place's first sixty (JUDGED_MEALS), then, where some were skipped, the next ones down.
  const verdicts = new Map<string, AuthorVerdict>()
  const year = new Date().getUTCFullYear()
  for (let round = 0; round < 6; round++) {
    const need = new Set<string>()
    for (const [, e] of candidates) for (const uid of pickPageMeals(e.meals, verdicts, JUDGED_MEALS).unjudged) need.add(uid)
    if (!need.size) break
    for (const [uid, verdict] of await judgeAuthors(db, [...need], year)) verdicts.set(uid, verdict)
  }

  return candidates
    .map(([placeId, e]): DirectoryPlace => {
      const seed = getPlaceSeed(placeId)
      const name = venueName(canonical.get(placeId)?.name || topVote(e.name) || '') || 'Unnamed place'
      // the count leaves out meals whose authors were judged hidden, so the page never claims meals it will not show
      const hiddenMeals = e.meals.filter((m) => m.uid && verdicts.get(m.uid)?.appear === false).length
      const listable = pickPageMeals(e.meals, verdicts, JUDGED_MEALS).picked
      const stored = (m: (typeof listable)[number]) => ({
        id: m.id,
        src: m.src,
        thumb: m.thumb,
        caption: isCleanCaption(m.caption) ? m.caption : '',
        mealType: m.mealType,
        username: m.handle,   // never the meal's old saved name: it outlives a rename, a deletion and the venue-visibility switch
        at: new Date(m.at).toISOString(),
      })
      // Website photo protection (Devon, 2 Dec 2026): the page's six, newest first. The app shows the rest.
      const shown = listable.slice(0, PLACE_PAGE_MEALS)
      const meals = shown.map(stored)
      // Globe pins and standings faces never use a pork or drink photo (lib/dish-wall). They chose from sixty meals
      // before the cap; when none of the six may be used, the newest one that may is kept for them, and only then.
      const cover = shown.some(photoAllowed) ? undefined : listable.slice(PLACE_PAGE_MEALS).find(photoAllowed)
      return {
        placeId,
        slug: placeSlug(name, placeId),
        hash: shortHash(placeId),
        name,
        where: seed ? placeLabel(seed) : (lookedUp.get(placeId) ?? null),
        address: seed?.address ?? '',
        lat: seed?.lat ?? canonical.get(placeId)?.lat ?? null,
        lng: seed?.lng ?? canonical.get(placeId)?.lng ?? null,
        cuisine: canonical.get(placeId)?.cuisine ?? [],
        since: Number.isFinite(e.first) ? new Date(e.first).toISOString() : null,
        meals,
        publicMealCount: Math.max(0, e.publicMealCount - hiddenMeals),
        indexable: meals.length >= INDEX_MIN_MEALS,
        ...(cover ? { cover: stored(cover) } : {}),
        ...(canonical.get(placeId)?.claimed ? { claimed: true } : {}),
      }
    })
    // a place left with nothing to show once hidden authors are out has no page, unless it must have one (a Maître d')
    .filter((p) => extra.has(p.placeId) || p.meals.length > 0 || (p.publicMealCount ?? 0) > 0)
    // most public meals first: every busy place now lists the same six photos, so the count orders them
    .sort((x, y) => (y.publicMealCount ?? 0) - (x.publicMealCount ?? 0) || y.meals.length - x.meals.length || x.name.localeCompare(y.name))
}

/** The small index derived from a directory: what the sitemap and static params need. */
export function indexOf(directory: DirectoryPlace[]): PlaceIndexEntry[] {
  return directory.map((p) => ({
    placeId: p.placeId,
    slug: p.slug,
    hash: p.hash,
    name: p.name,
    city: p.where?.city ?? null,
    indexable: p.indexable,
    meals: p.publicMealCount ?? p.meals.length,
  }))
}

/** Distinct places with meals, meals in the last 30 days, and the busiest places. */
export async function computePlaceStats(db: Firestore, meals?: QueryDocumentSnapshot[]): Promise<PlaceStats> {
  const cutoff = Timestamp.fromMillis(Date.now() - THIRTY_DAYS_MS)
  const [mealDocs, recentSnap] = await Promise.all([
    meals ?? db.collection('meals').select('placeProviderId', 'locationName').get().then(snap => snap.docs),
    db.collection('meals').where('createdAt', '>=', cutoff).count().get(),
  ])
  const byPlace = new Map<string, { name: string; meals: number }>()
  for (const doc of mealDocs) {
    const d = doc.data()
    const id = str(d.placeProviderId)
    if (!id) continue
    const entry = byPlace.get(id) ?? { name: venueName(str(d.locationName)), meals: 0 }
    entry.meals += 1
    if (!entry.name) entry.name = venueName(str(d.locationName))
    byPlace.set(id, entry)
  }
  const topPlaces = [...byPlace.values()]
    .filter((p) => p.name)
    .sort((a, b) => b.meals - a.meals)
    .slice(0, TOP_PLACES)
  return {
    places: clamp(byPlace.size, FALLBACK_PLACE_STATS.places),
    recentMeals: clamp(recentSnap.data().count, FALLBACK_PLACE_STATS.recentMeals),
    mealCount: clamp(mealDocs.length, FALLBACK_PLACE_STATS.mealCount),
    topPlaces,
  }
}

function clamp(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback
  return Math.floor(value)
}

function topVote(votes?: Map<string, number>): string {
  if (!votes) return ''
  let best = ''
  let n = 0
  for (const [name, count] of votes) if (count > n) (best = name), (n = count)
  return best
}

function toMillis(v: unknown): number | null {
  if (!v || typeof v !== 'object') return null
  const t = v as { toMillis?: () => number; _seconds?: number }
  if (typeof t.toMillis === 'function') return t.toMillis()
  if (typeof t._seconds === 'number') return t._seconds * 1000
  return null
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function wholeCount(v: unknown): number {
  return Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0
}
