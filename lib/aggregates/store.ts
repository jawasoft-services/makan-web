import { createHash } from 'node:crypto'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { DirectoryPlace, EatStandings, MaitredList, PlaceIndexEntry, PlaceStats } from './types'
import { parseMaitredList } from './maitred'
import { assembleEatStandings } from './assemble'
import type { PublicVenueSnapshot } from '@/lib/public-venues'

/**
 * Where the aggregates live in Firestore, and how they are written and read.
 *
 *   webAggregates/meta                       lastRunAt (every run: the heartbeat)
 *   webAggregates/standings                  { all, matchups, computedAt }: the views are rebuilt on read
 *   webAggregates/stats                      PlaceStats
 *   webAggregates/maitred                    MaitredList
 *   webAggregates/placeIndex                 { set, shards, count, contentHash, retired } + shards-{set}/{n} of 500 entries
 *   webAggregates/places/items/{placeId}     DirectoryPlace
 *   webAggregates/publicVenues               { shards, count, excludedIds, contentHash } + shards/{n} of 2,000 venues
 *
 * (Firestore paths alternate collection and document, so the per-place
 * documents sit one level under a `places` document, which is otherwise
 * empty.) Every content document carries a contentHash; a write is skipped
 * when the hash matches, so an hour with no new meals writes only the
 * heartbeat. A Firestore document is capped at 1 MB, which is why places
 * are separate documents and the index is sharded.
 *
 * This module writes to webAggregates/* only. It must never write to meals,
 * restaurants, users or anything the app reads or writes.
 */

const ROOT = 'webAggregates'
const SHARD_SIZE = 500
const VENUE_SHARD_SIZE = 2000
/**
 * How long after the last cron run the stored venue exclusions are still trusted. Past it, each server rescans
 * restaurants once an hour (lib/public-venues), so a venue taken down while the cron is stopped is hidden about
 * an hour later, as Devon approved: at most 70 minutes plus the one-minute heartbeat. Every run completes a few
 * seconds to a minute after the hour, so 70 minutes is never reached while the cron runs.
 */
export const MAX_AGE_MS = 70 * 60 * 1000

export function hashOf(payload: unknown): string {
  return createHash('sha1').update(JSON.stringify(payload)).digest('hex')
}

interface Stored<T> {
  payload: T
  contentHash: string
  updatedAt: Timestamp
}

class AggregateIntegrityError extends Error {}
const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
const position = (value: unknown) => value === null || (count(value) && value > 0)
const coordinate = (value: unknown, bound: number) => value === null || (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= bound)
const unique = (values: unknown[], key: string) => new Set(values.map(value => record(value)?.[key])).size === values.length
// Match indexOf's legacy hash order; Firestore map key order is not a content change.
const orderedIndex = (entries: PlaceIndexEntry[]) => entries.map(({ placeId, slug, hash, name, city, indexable, meals }) => ({ placeId, slug, hash, name, city, indexable, meals }))
const matchesIndexHash = (entries: PlaceIndexEntry[], expected: string) => hashOf(entries) === expected || hashOf(orderedIndex(entries)) === expected

function standingRow(value: unknown): boolean {
  const row = record(value)
  if (!row) return false
  const where = record(row.where)
  return ['placeId', 'slug', 'name'].every(key => text(row[key]))
    && ['eats', 'yeets', 'ties', 'matchups', 'publicMeals'].every(key => count(row[key]))
    && typeof row.eatRate === 'number' && Number.isFinite(row.eatRate) && row.eatRate >= 0 && row.eatRate <= 1
    && (row.since === null || date(row.since))
    && (row.where === null || Boolean(where && text(where.city) && text(where.country)))
    && coordinate(row.lat, 90) && coordinate(row.lng, 180)
    && Array.isArray(row.recentCaptions) && row.recentCaptions.every(caption => typeof caption === 'string')
    && position(row.rank) && position(row.cityRank)
}

function validStandings(value: unknown): value is EatStandings {
  const data = record(value)
  if (!data || !Array.isArray(data.rows) || !Array.isArray(data.all) || !Array.isArray(data.cities)) return false
  return data.rows.every(standingRow) && unique(data.rows, 'placeId')
    && data.all.every(standingRow) && unique(data.all, 'placeId')
    && data.cities.every(value => {
      const city = record(value)
      return city && ['slug', 'city', 'country'].every(key => text(city[key]))
        && Array.isArray(city.rows) && city.rows.every(standingRow) && unique(city.rows, 'placeId')
    }) && unique(data.cities, 'slug')
    && ['belowFloor', 'matchups', 'countries'].every(key => count(data[key]))
    && (date(data.computedAt) || (data.computedAt === '' && !data.rows.length && !data.all.length && !data.cities.length))
}

function compatibleStandings(value: unknown): unknown {
  const data = record(value)
  if (!data) return value
  // Coordinates were added after the first standings payloads. Missing fields
  // mean unlocated, not malformed evidence; the reader can hydrate them later.
  const locate = (value: unknown) => {
    const row = record(value)
    return row ? { ...row, lat: row.lat === undefined ? null : row.lat, lng: row.lng === undefined ? null : row.lng } : value
  }
  return { ...data,
    rows: Array.isArray(data.rows) ? data.rows.map(locate) : data.rows,
    all: Array.isArray(data.all) ? data.all.map(locate) : data.all,
    cities: Array.isArray(data.cities) ? data.cities.map(value => {
      const city = record(value)
      return city ? { ...city, rows: Array.isArray(city.rows) ? city.rows.map(locate) : city.rows } : value
    }) : data.cities,
  }
}

function validStats(value: unknown): value is PlaceStats {
  const data = record(value)
  return Boolean(data && ['places', 'recentMeals', 'mealCount'].every(key => count(data[key]))
    && Array.isArray(data.topPlaces) && data.topPlaces.every(value => {
      const place = record(value)
      return place && text(place.name) && count(place.meals)
    }))
}

async function readDoc<T>(db: Firestore, ref: FirebaseFirestore.DocumentReference): Promise<T | null> {
  const snap = await ref.get()
  if (!snap.exists) return null
  const d = snap.data() as Partial<Stored<T>> | undefined
  return d && d.payload !== undefined ? (d.payload as T) : null
}

/** When the cron last ran, or null if never. */
export async function readLastRun(db: Firestore): Promise<Date | null> {
  const snap = await db.collection(ROOT).doc('meta').get()
  const at = snap.exists ? (snap.data()?.lastRunAt as Timestamp | undefined) : undefined
  if (!(at instanceof Timestamp)) return null
  const value = at.toDate()
  return Number.isFinite(value.getTime()) && value.getTime() <= Date.now() ? value : null
}

/**
 * The stored table is every ranked place once (`all`). Its views (ranked rows, city tables, counts) are rebuilt
 * on read with the same function the cron uses, so they are the ones the cron computed. Before 16 Dec 2026 the
 * whole EatStandings was stored, every row up to three times; that shape is still read until the next run.
 */
export async function readStandings(db: Firestore): Promise<EatStandings | null> {
  const value = compatibleStandings(await readDoc<unknown>(db, db.collection(ROOT).doc('standings')))
  if (value === null) return null
  const stored = record(value)
  if (stored && Array.isArray(stored.all) && stored.rows === undefined && stored.cities === undefined) {
    const all = stored.all
    if (!(all.every(standingRow) && unique(all, 'placeId') && count(stored.matchups)
      && (date(stored.computedAt) || (stored.computedAt === '' && !all.length)))) throw new AggregateIntegrityError('Invalid standings aggregate.')
    return assembleEatStandings(all as EatStandings['all'], stored.matchups, stored.computedAt as string)
  }
  if (!validStandings(value)) throw new AggregateIntegrityError('Invalid standings aggregate.')
  return value
}

/** Firestore refuses a document over 1 MiB; stay well under it (JSON bytes approximate Firestore's own count). */
export const MAX_DOC_BYTES = 900_000
export function docBytes(value: unknown): number {
  let bytes = 0
  for (const character of JSON.stringify(value)) {
    const code = character.codePointAt(0) ?? 0
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return bytes
}

export async function readMaitred(db: Firestore): Promise<MaitredList | null> {
  const root = db.collection(ROOT)
  const [content, meta] = await Promise.all([root.doc('maitred').get(), root.doc('meta').get()])
  const stored = content.data()
  const payload = parseMaitredList(stored?.payload)
  if (!payload) return null
  const proof = meta.data()?.maitredVerification
  // A successful unchanged run still reverified its source. Its proof lives in
  // the existing meta write, bound to exactly this schema and content. Neither
  // cron completion time nor a mismatched/legacy proof can extend freshness.
  const hash = maitredContentHash(payload)
  if (proof?.schemaVersion === payload.schemaVersion && stored?.contentHash === hash && proof.contentHash === hash
    && typeof proof.verifiedAt === 'number' && Number.isFinite(proof.verifiedAt) && proof.verifiedAt >= payload.verifiedAt) {
    return { ...payload, verifiedAt: proof.verifiedAt }
  }
  return payload
}

function maitredContentHash(payload: MaitredList): string {
  const { verifiedAt: _verifiedAt, ...body } = payload
  void _verifiedAt
  return hashOf(body)
}

export async function readStats(db: Firestore): Promise<PlaceStats | null> {
  const value = await readDoc<unknown>(db, db.collection(ROOT).doc('stats'))
  if (value === null) return null
  if (!validStats(value)) throw new AggregateIntegrityError('Invalid statistics aggregate.')
  return value
}

/**
 * The index's shards live in a collection named by their content (`shards-{set}`), so a new index is written
 * beside the published one and only the manifest switches between them: a reader never meets half a change, and
 * a failed write leaves the published index whole. Manifests written before 16 Dec 2026 have no set: `shards`.
 * Each publication keeps the set it replaced (`retired`) for one more run, for readers still on that manifest.
 */
function indexShards(db: Firestore, set: unknown) {
  return db.collection(ROOT).doc('placeIndex').collection(typeof set === 'string' && set ? `shards-${set}` : 'shards')
}

export async function readPlaceIndex(db: Firestore): Promise<PlaceIndexEntry[] | null> {
  const meta = await db.collection(ROOT).doc('placeIndex').get()
  if (!meta.exists) return null
  const manifest = meta.data() ?? {}
  const shards: unknown = manifest.shards
  if (!count(shards) || (manifest.count !== undefined && !count(manifest.count))
    || (manifest.contentHash !== undefined && !text(manifest.contentHash))) throw new AggregateIntegrityError('Invalid place index manifest.')
  if (manifest.count !== undefined && shards !== Math.ceil(manifest.count / SHARD_SIZE)) throw new AggregateIntegrityError('Place index shard count mismatch.')
  if (manifest.set !== undefined && !(typeof manifest.set === 'string' && /^[0-9a-f]{16}$/.test(manifest.set))) throw new AggregateIntegrityError('Invalid place index set.')
  const docs = shards ? await db.getAll(...Array.from({ length: shards }, (_, i) => indexShards(db, manifest.set).doc(String(i)))) : []
  if (docs.length !== shards) throw new AggregateIntegrityError('Missing place index shards.')
  const out: PlaceIndexEntry[] = []
  for (const d of docs) {
    const entries: unknown = d.data()?.entries
    if (!d.exists || !Array.isArray(entries) || !entries.length || entries.length > SHARD_SIZE
      || entries.some(entry => !text(record(entry)?.placeId))) throw new AggregateIntegrityError('Missing or invalid place index shard.')
    out.push(...entries)
  }
  if (!unique(out, 'placeId')) throw new AggregateIntegrityError('Duplicate place IDs in index.')
  // Older valid manifests did not carry count/hash; verify either whenever supplied.
  if (manifest.count !== undefined && out.length !== manifest.count) throw new AggregateIntegrityError('Place index entry count mismatch.')
  if (manifest.contentHash !== undefined && !matchesIndexHash(out, manifest.contentHash)) throw new AggregateIntegrityError('Place index content hash mismatch.')
  return out
}

/**
 * The app's public restaurant projections as the cron last read them (lib/public-venues.ts): every shard
 * carries its manifest's hash, so a read that meets a half-published change fails instead of mixing two runs.
 * Null when the cron has not written them yet.
 */
export async function readPublicVenuesAggregate(db: Firestore): Promise<PublicVenueSnapshot | null> {
  const meta = await db.collection(ROOT).doc('publicVenues').get()
  if (!meta.exists) return null
  const manifest = meta.data() ?? {}
  const shards: unknown = manifest.shards
  const excludedIds: unknown = manifest.excludedIds
  if (!count(shards) || !count(manifest.count) || !text(manifest.contentHash) || shards !== Math.ceil(manifest.count / VENUE_SHARD_SIZE)
    || !Array.isArray(excludedIds) || !excludedIds.every(text)) throw new AggregateIntegrityError('Invalid public venue manifest.')
  const docs = shards ? await db.getAll(...Array.from({ length: shards }, (_, i) => db.collection(ROOT).doc('publicVenues').collection('shards').doc(String(i)))) : []
  const venues: PublicVenueSnapshot['venues'] = []
  for (const d of docs) {
    const data = d.data()
    if (!d.exists || data?.contentHash !== manifest.contentHash || !Array.isArray(data.venues)) throw new AggregateIntegrityError('Missing or mismatched public venue shard.')
    venues.push(...data.venues)
  }
  if (venues.length !== manifest.count || !unique(venues, 'placeId')) throw new AggregateIntegrityError('Public venue count mismatch.')
  return { venues, excludedIds: excludedIds as string[] }
}

export async function readPlace(db: Firestore, placeId: string): Promise<DirectoryPlace | null> {
  return readDoc<DirectoryPlace>(db, db.collection(ROOT).doc('places').collection('items').doc(placeId))
}

export async function readPlaces(db: Firestore, placeIds: string[]): Promise<Map<string, DirectoryPlace>> {
  const out = new Map<string, DirectoryPlace>()
  for (let i = 0; i < placeIds.length; i += 100) {
    const docs = await db.getAll(...placeIds.slice(i, i + 100).map((id) => db.collection(ROOT).doc('places').collection('items').doc(id)))
    for (const d of docs) {
      const payload = d.exists ? (d.data()?.payload as DirectoryPlace | undefined) : undefined
      if (payload) out.set(d.id, payload)
    }
  }
  return out
}

export interface WriteSummary {
  written: number
  skipped: number
  removed: number
}

/**
 * Writes every aggregate whose content changed, and the heartbeat. The
 * standings' computedAt is excluded from the hash so an unchanged table
 * keeps its earlier date (the page shows it as "Updated"); it is replaced
 * only when the content is.
 */
export async function writeAggregates(
  db: Firestore,
  data: { standings: EatStandings; directory: DirectoryPlace[]; index: PlaceIndexEntry[]; stats: PlaceStats; maitred: MaitredList; publicVenues: PublicVenueSnapshot },
): Promise<WriteSummary> {
  // Do not let a legacy producer overwrite the explicit-state public contract.
  const maitred = parseMaitredList(data.maitred)
  if (!maitred) throw new Error('Unsupported Maître d’ aggregate schema.')
  const summary: WriteSummary = { written: 0, skipped: 0, removed: 0 }
  const now = Timestamp.now()
  const root = db.collection(ROOT)

  // Existing hashes, one read per content document.
  const [standingsSnap, statsSnap, indexMetaSnap, maitredSnap, venuesMetaSnap] = await Promise.all([root.doc('standings').get(), root.doc('stats').get(), root.doc('placeIndex').get(), root.doc('maitred').get(), root.doc('publicVenues').get()])
  const existingPlaces = await root.doc('places').collection('items').select('contentHash').get()
  const placeHash = new Map<string, string>()
  for (const d of existingPlaces.docs) placeHash.set(d.id, String(d.data()?.contentHash ?? ''))

  // Each publication phase waits for every write promise: close() alone can
  // resolve after permanent per-document failures. Never publish proof for it.
  const phase = () => {
    const batch = db.bulkWriter()
    batch.onWriteError(err => err.failedAttempts < 3)
    const failures: string[] = []
    const pending: Promise<void>[] = []
    const track = (ref: FirebaseFirestore.DocumentReference, operation: Promise<unknown>) => {
      pending.push(operation.then(() => undefined, error => { failures.push(`${ref.path}: ${String(error)}`) }))
    }
    return {
      set: (ref: FirebaseFirestore.DocumentReference, value: FirebaseFirestore.DocumentData) => track(ref, batch.set(ref, value)),
      delete: (ref: FirebaseFirestore.DocumentReference) => track(ref, batch.delete(ref)),
      async close() {
        await batch.close()
        await Promise.all(pending)
        if (failures.length) throw new Error(`${failures.length} aggregate writes failed; first: ${failures[0]}`)
      },
    }
  }
  const writer = phase()
  const put = (ref: FirebaseFirestore.DocumentReference, payload: unknown, hash: string) => {
    writer.set(ref, { payload, contentHash: hash, updatedAt: now })
    summary.written += 1
  }

  // Standings: every place once, hashed without computedAt. No page shows recentCaptions, so a table too big
  // for one document is stored without them; one still too big is not written (logged), and the stored table
  // stays while every other aggregate and the heartbeat still publish.
  const standingsStored = { all: data.standings.all, matchups: data.standings.matchups, computedAt: data.standings.computedAt }
  const standingsHash = hashOf({ format: 'all', all: standingsStored.all, matchups: standingsStored.matchups })
  const fits = (payload: unknown) => docBytes({ payload, contentHash: standingsHash, updatedAt: 0 }) <= MAX_DOC_BYTES
  if (standingsSnap.data()?.contentHash === standingsHash) summary.skipped += 1
  else if (fits(standingsStored)) put(root.doc('standings'), standingsStored, standingsHash)
  else {
    const trimmed = { ...standingsStored, all: standingsStored.all.map(row => ({ ...row, recentCaptions: [] })) }
    if (fits(trimmed)) {
      console.warn(`aggregates: standings stored without captions; ${docBytes(standingsStored)} bytes is over ${MAX_DOC_BYTES}.`)
      put(root.doc('standings'), trimmed, standingsHash)
    } else {
      console.error(`aggregates: standings not written; ${docBytes(trimmed)} bytes without captions is over ${MAX_DOC_BYTES}.`)
      summary.skipped += 1
    }
  }

  const statsHash = hashOf(data.stats)
  if (statsSnap.data()?.contentHash === statsHash) summary.skipped += 1
  else put(root.doc('stats'), data.stats, statsHash)

  // Verification age is not content. The existing meta write carries a new
  // source-read proof even when this content document does not need rewriting.
  const maitredHash = maitredContentHash(maitred)
  if (maitredSnap.data()?.contentHash === maitredHash) summary.skipped += 1
  else put(root.doc('maitred'), maitred, maitredHash)

  // Index: sharded, one hash over the whole list on the meta document.
  const indexHash = hashOf(data.index)
  let unchangedIndex = false
  if (indexMetaSnap.data()?.contentHash === indexHash) {
    try {
      const existing = await readPlaceIndex(db)
      unchangedIndex = existing !== null && matchesIndexHash(existing, indexHash)
    } catch (error) {
      if (!(error instanceof AggregateIntegrityError)) {
        await writer.close()
        throw error
      }
      // A prior partial publication needs repair even when its manifest hash matches.
    }
  }
  const shards = Math.ceil(data.index.length / SHARD_SIZE)
  const indexSet = indexHash.slice(0, 16)
  const publishedIndex = indexMetaSnap.data() ?? {}
  const shardCount = (value: unknown) => count(value) ? value : 0
  // The set now published becomes the retired one; the set retired before it is no longer read by anyone.
  const current = { set: typeof publishedIndex.set === 'string' ? publishedIndex.set : '', shards: shardCount(publishedIndex.shards) }
  const retiredValue = record(publishedIndex.retired)
  const retired = retiredValue && typeof retiredValue.set === 'string' ? { set: retiredValue.set, shards: shardCount(retiredValue.shards) } : null
  if (unchangedIndex) summary.skipped += 1
  else {
    for (let i = 0; i < shards; i += 1) {
      writer.set(indexShards(db, indexSet).doc(String(i)), { entries: data.index.slice(i * SHARD_SIZE, (i + 1) * SHARD_SIZE), updatedAt: now })
    }
    summary.written += 1
  }

  // Public venues: sharded like the index, one hash over venues and exclusions. Each shard repeats the hash, so
  // the manifest can follow the shards (publication phase) and a reader never mixes two runs.
  const venuesHash = hashOf(data.publicVenues)
  const venueShards = Math.ceil(data.publicVenues.venues.length / VENUE_SHARD_SIZE)
  let unchangedVenues = false
  if (venuesMetaSnap.data()?.contentHash === venuesHash) {
    // As with the index: a matching manifest over a missing or mismatched shard is repaired, not skipped.
    try { unchangedVenues = (await readPublicVenuesAggregate(db)) !== null }
    catch (error) {
      if (!(error instanceof AggregateIntegrityError)) {
        await writer.close()
        throw error
      }
    }
  }
  if (unchangedVenues) summary.skipped += 1
  else {
    for (let i = 0; i < venueShards; i += 1) {
      writer.set(root.doc('publicVenues').collection('shards').doc(String(i)), { venues: data.publicVenues.venues.slice(i * VENUE_SHARD_SIZE, (i + 1) * VENUE_SHARD_SIZE), contentHash: venuesHash, updatedAt: now })
    }
    summary.written += 1
  }

  // Places: one document each, hash-gated; documents for places that no
  // longer qualify are removed.
  const keep = new Set<string>()
  for (const place of data.directory) {
    keep.add(place.placeId)
    const hash = hashOf(place)
    if (placeHash.get(place.placeId) === hash) summary.skipped += 1
    else put(root.doc('places').collection('items').doc(place.placeId), place, hash)
  }
  for (const id of placeHash.keys()) {
    if (keep.has(id)) continue
    writer.delete(root.doc('places').collection('items').doc(id))
    summary.removed += 1
  }

  await writer.close()
  if (!unchangedIndex || !unchangedVenues) {
    const publication = phase()
    if (!unchangedIndex) publication.set(root.doc('placeIndex'), { set: indexSet, shards, count: data.index.length, contentHash: indexHash, updatedAt: now,
      retired: current.set === indexSet ? retired : current })
    if (!unchangedVenues) {
      publication.set(root.doc('publicVenues'), { shards: venueShards, count: data.publicVenues.venues.length, excludedIds: data.publicVenues.excludedIds, contentHash: venuesHash, updatedAt: now })
      const previousValue: unknown = venuesMetaSnap.data()?.shards
      const previous = count(previousValue) ? previousValue : 0
      for (let i = venueShards; i < previous; i += 1) publication.delete(root.doc('publicVenues').collection('shards').doc(String(i)))
    }
    await publication.close()
  }
  const completion = phase()
  completion.set(root.doc('meta'), {
    lastRunAt: now, places: data.directory.length, standingsRows: data.standings.rows.length,
    maitredVerification: { schemaVersion: maitred.schemaVersion, contentHash: maitredHash, verifiedAt: maitred.verifiedAt },
  })
  await completion.close()
  // Remove the index set two publications old, after the heartbeat: a failure here only leaves unread documents.
  if (!unchangedIndex && retired && retired.set !== indexSet && retired.set !== current.set) {
    const cleanup = phase()
    for (let i = 0; i < retired.shards; i += 1) cleanup.delete(indexShards(db, retired.set).doc(String(i)))
    try { await cleanup.close() } catch (error) { console.error('aggregates: retired index shards not removed.', error instanceof Error ? error.message : error) }
  }
  return summary
}
