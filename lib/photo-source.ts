import 'server-only'
import { getDb } from '@/lib/firebase-admin'
import { getMaitredPhotoAddress } from '@/lib/maitred'
import { MEAL_PHOTO_ID, storageSource, type SubjectPhotoKind } from '@/lib/photo'
import { getPlaceDirectoryWithSources } from '@/lib/place-directory'
import { getLinkedPlace } from '@/lib/place-link'
import { loadAuthorMayAppear } from '@/lib/place-meals-data'
import { isPublicMeal, PUBLIC_MEAL_FIELDS } from '@/lib/public-meal'
import { getPublicProfile } from '@/lib/public-profile'
import { PROFILE_KEY } from '@/lib/public-profile-data'
import { shareV2PagesOn } from '@/lib/share-v2'
import { getSharedMeal } from '@/lib/shared-meal'
import { WEBSITE_FIXTURES, fixtureMeal } from '@/lib/website-fixtures'

/**
 * Website photo protection (Devon, 2 Dec 2026): where the photo route finds the file behind an address.
 * The address names a meal (or another subject); this module decides, on the server, whether that photo may
 * be shown at all and which file it is. The file's address never leaves the server.
 *
 * A meal's photo is served only when the meal passes the gates the pages themselves use: public today, not
 * deleted, a draft or moderated (lib/public-meal.ts), and by an account that may appear on a public page
 * (in good standing, old enough, not being deleted: lib/profile-visibility.ts). Knowing an id is never enough.
 *
 * Cost. A photo request reaches this module only when the CDN has no copy. It then looks, in order, at:
 *   1. its own answers from the last ten minutes (no read);
 *   2. the place directory the pages already cache (lib/place-directory.ts), whose meals passed those gates
 *      when the hourly aggregate was built: no read beyond what the pages make;
 *   3. Firestore, for a meal the directory does not list (the home wall, a shared meal, a profile): the meal
 *      through a field mask (1 read) and its author's standing (3 reads, kept ten minutes per author).
 * A small size (240 px and under: globe pins, standings faces, wall tiles) is made from the app's own small copy
 * of the photo when it has one, as those places showed that copy before: a download of tens of kilobytes, not
 * the 1-3 MB original.
 */
export type PhotoSource = { remote: string } | { local: string }
/** A meal's two files: the original, and the app's small copy (the original again when it made none). */
type MealFiles = { full: PhotoSource; small: PhotoSource }
/**
 * Thrown instead of a database read when the visitor has asked for too many photos nobody has looked up yet
 * (lib/photo-serve.ts): a script walking made-up ids costs a read each, a page of real photos does not.
 */
export class PhotoBusy extends Error {}

/** The widest size made from the small copy. */
export const SMALL_PHOTO_MAX = 240

const MEMO_MS = 10 * 60 * 1000
const MEMO_MAX = 5000
type Memo<T> = Map<string, { at: number; value: T }>
const meals: Memo<MealFiles | null> = new Map()
const authors: Memo<boolean> = new Map()

function recall<T>(memo: Memo<T>, key: string): { value: T } | null {
  const hit = memo.get(key)
  return hit && Date.now() - hit.at < MEMO_MS ? { value: hit.value } : null
}
function keep<T>(memo: Memo<T>, key: string, value: T): T {
  if (memo.size >= MEMO_MAX) memo.clear()   // bounded: at worst the next few lookups read again
  memo.set(key, { at: Date.now(), value })
  return value
}

/** A fixture's bundled photo, by the same allow-list the place card uses. Never a path a request chose. */
const LOCAL_FIXTURE = /^\/redesign\/[a-z0-9-]+\.(jpg|png|webp)$/

/** A stored address as the file to fetch, or null when it is not one of Makan's own photos. */
function sourceOf(address: unknown): PhotoSource | null {
  if (typeof address !== 'string' || !address) return null
  if (WEBSITE_FIXTURES) return LOCAL_FIXTURE.test(address) ? { local: address } : null
  const remote = storageSource(address)
  return remote ? { remote } : null
}

type Stored = { src: string; thumb: string }
let directory: { at: number; photos: Map<string, Stored> } | null = null
let directoryRead: Promise<Map<string, Stored> | null> | null = null

/** The original, and the small copy when it is one of Makan's own files. Null when the original is not. */
function filesOf(src: unknown, thumb: unknown): MealFiles | null {
  const full = sourceOf(src)
  return full ? { full, small: sourceOf(thumb) ?? full } : null
}

/** Meal id → photo addresses, for every meal a restaurant page lists. Rebuilt at most every ten minutes. */
async function directoryPhotos(): Promise<Map<string, Stored> | null> {
  if (directory && Date.now() - directory.at < MEMO_MS) return directory.photos
  // one rebuild at a time: a burst of cold photos shares it
  directoryRead ??= (async () => {
    try {
      const places = await getPlaceDirectoryWithSources()
      if (!places) return null
      const photos = new Map<string, Stored>()
      for (const place of places) for (const meal of place.cover ? [...place.meals, place.cover] : place.meals) photos.set(meal.id, { src: meal.src, thumb: meal.thumb })
      directory = { at: Date.now(), photos }
      return photos
    } finally {
      directoryRead = null
    }
  })()
  return directoryRead
}

/**
 * The photo of a meal, or null when there is nothing to show (unknown, not public, moderated, deleted, a
 * hidden author). Throws when the answer could not be read: the route then says "try later", never "gone".
 */
export async function mealPhotoSource(id: string, width: number = Infinity, mayRead: () => boolean = () => true): Promise<PhotoSource | null> {
  const files = await mealFiles(id, mayRead)
  return files ? (width <= SMALL_PHOTO_MAX ? files.small : files.full) : null
}

async function mealFiles(id: string, mayRead: () => boolean): Promise<MealFiles | null> {
  if (!MEAL_PHOTO_ID.test(id)) return null
  if (WEBSITE_FIXTURES) {
    const meal = fixtureMeal(id)
    return meal && isPublicMeal(meal) ? filesOf(meal.imageURL, '') : null
  }
  const known = recall(meals, id)
  if (known) return known.value
  const listed = (await directoryPhotos())?.get(id)
  if (listed) return keep(meals, id, filesOf(listed.src, listed.thumb))

  if (!mayRead()) throw new PhotoBusy()
  const db = getDb()
  if (!db) throw new Error('Photo lookup unavailable.')
  const [snap] = await db.getAll(db.doc(`meals/${id}`), { fieldMask: ['imageURL', 'thumbnailUrl', 'userID', 'uid', ...PUBLIC_MEAL_FIELDS] })
  const meal = snap?.data()
  if (!meal || !isPublicMeal(meal)) return keep(meals, id, null)
  const source = filesOf(meal.imageURL, meal.thumbnailUrl)
  if (!source) return keep(meals, id, null)
  // A meal with no owner id stays, as on the meal page and the restaurant page (the oldest meals carry none).
  const uid = [meal.userID, meal.uid].map((value) => (typeof value === 'string' ? value.trim() : '')).find(Boolean) ?? ''
  if (uid) {
    if (uid.includes('/')) return keep(meals, id, null)
    const judged = recall(authors, uid)
    const mayAppear = judged ? judged.value : keep(authors, uid, await loadAuthorMayAppear(db, uid, new Date().getUTCFullYear()))
    if (!mayAppear) return keep(meals, id, null)
  }
  return keep(meals, id, source)
}

const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/

const subjects: Memo<PhotoSource | null> = new Map()

/**
 * A photo found by its subject. Each kind reads the reader its page reads, so the photo is shown exactly while
 * the page would show it:
 *   holder, crown   the Maître d' list (lib/maitred.ts), held in memory: the holder's profile photo and the
 *                   venue's meal photo. No read.
 *   place           a shared place link's venue photo (lib/place-link.ts): its own five-minute cache, 1 read.
 *   profile, author a public profile's photo and a shared meal's author photo, only while the Share v2 pages
 *                   that show them are on. These load the profile or the meal as their page does (several
 *                   reads), so the answer is kept ten minutes and new lookups are rate limited (`mayRead`).
 */
export async function subjectPhotoSource(kind: SubjectPhotoKind, id: string, mayRead: () => boolean = () => true): Promise<PhotoSource | null> {
  if (kind === 'holder' || kind === 'crown') {
    if (!PLACE_ID.test(id)) return null
    const address = await getMaitredPhotoAddress(kind, id)
    if (address === undefined) throw new Error('Photo lookup unavailable.')
    return sourceOf(address)
  }
  const valid = kind === 'place' ? PLACE_ID.test(id) : shareV2PagesOn() && (kind === 'profile' ? PROFILE_KEY : MEAL_PHOTO_ID).test(id)
  if (!valid) return null
  const key = `${kind}|${id}`
  const known = WEBSITE_FIXTURES ? null : recall(subjects, key)
  if (known) return known.value
  if (!mayRead()) throw new PhotoBusy()
  const address = kind === 'place' ? (await getLinkedPlace(id))?.imageUrl : kind === 'profile' ? (await getPublicProfile(id))?.avatar : (await getSharedMeal(id))?.avatar
  return keep(subjects, key, sourceOf(address))
}
