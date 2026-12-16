import type { Firestore } from 'firebase-admin/firestore'
import { MAX_AGE_MS, readLastRun } from './store'

/**
 * How page renders reach the hourly aggregates without paying for them on every render (RM20616 read cost,
 * 16 Dec 2026). From 11 Dec the website read about 12-25M Firestore documents a day: its readers sat behind
 * `unstable_cache`, which in production kept missing, so place renders re-ran a full `restaurants` scan.
 * Here no render depends on Next's data cache:
 *
 *   - The cron's heartbeat (`webAggregates/meta.lastRunAt`) is read at most once a minute per server.
 *   - Each aggregate is read once per cron run per server, then kept in memory until the heartbeat moves.
 *   - Concurrent renders share one read. A failed read keeps the last good copy when there is one, and that
 *     copy is served for RETRY_MS before the read is tried again. With no copy, the next render retries
 *     (a stored aggregate is one to three documents), so a recovered read shows at once.
 *
 * The memo lives on `globalThis` so every route bundle in one server process shares it, and is keyed by
 * the database handle so separate test lanes never share it. Pages therefore show a cron run's content
 * within about a minute of the run, where the old one-hour data caches allowed up to an hour more.
 */
const HEARTBEAT_MS = 60 * 1000
const RETRY_MS = 30 * 1000

interface Slot { key: string; run: number | null; value: unknown; until: number | null }
interface Memo {
  heartbeat: { at: number; run: number | null } | null
  heartbeatRead: Promise<number | null> | null
  slots: Map<string, Slot>
  loads: Map<string, Promise<unknown>>
  warnedRun: number | null | undefined
}

const SHARED = Symbol.for('makan.web.aggregateMemo')
type Shared = { [SHARED]?: WeakMap<Firestore, Memo> }
const memos = ((globalThis as Shared)[SHARED] ??= new WeakMap<Firestore, Memo>())

function memoOf(db: Firestore): Memo {
  let memo = memos.get(db)
  if (!memo) {
    memo = { heartbeat: null, heartbeatRead: null, slots: new Map(), loads: new Map(), warnedRun: undefined }
    memos.set(db, memo)
  }
  return memo
}

const message = (error: unknown) => error instanceof Error ? error.message : error
const when = (run: number | null) => run === null ? 'never' : new Date(run).toISOString()

/** True when the cron has not completed within MAX_AGE_MS (one missed hourly run is tolerated). */
export function isStaleRun(run: number | null): boolean {
  return run === null || Date.now() - run >= MAX_AGE_MS
}

/**
 * The last cron run (ms), read at most once a minute per server. Null: the cron has never completed. A failed
 * read keeps the last known run, asked again after RETRY_MS; with none known it fails.
 */
export async function currentRun(db: Firestore): Promise<number | null> {
  const memo = memoOf(db)
  const now = Date.now()
  if (memo.heartbeat && now >= memo.heartbeat.at && now - memo.heartbeat.at < HEARTBEAT_MS) return memo.heartbeat.run
  if (memo.heartbeatRead) return memo.heartbeatRead
  const read = readLastRun(db).then(last => {
    const run = last ? last.getTime() : null
    memo.heartbeat = { at: Date.now(), run }
    // One line per run, so a stopped cron is visible in the logs without one line per render.
    if (memo.warnedRun !== run && isStaleRun(run)) {
      memo.warnedRun = run
      console.error(`aggregates: last cron run ${when(run)}; pages keep the stored aggregates.`)
    }
    return run
  }, error => {
    console.error('aggregates: heartbeat unavailable.', message(error))
    if (memo.heartbeat) {
      // Keep the run already known; ask again once RETRY_MS has passed.
      memo.heartbeat = { at: Date.now() - HEARTBEAT_MS + RETRY_MS, run: memo.heartbeat.run }
      return memo.heartbeat.run
    }
    throw error
  }).finally(() => { if (memo.heartbeatRead === read) memo.heartbeatRead = null })
  memo.heartbeatRead = read
  return read
}

/**
 * One aggregate, read once per cron run per server. `load` is handed the run it reads for. `keyOf` can split a
 * run further (the venue projections refresh hourly while the cron is stopped). A failure is not kept as a
 * value: with an earlier copy it is logged and that copy served until RETRY_MS has passed; without one it is
 * thrown, and the next call reads again.
 */
export async function perRun<T>(db: Firestore, name: string, load: (run: number | null) => Promise<T>,
  keyOf: (run: number | null) => string = run => String(run)): Promise<T> {
  const memo = memoOf(db)
  const run = await currentRun(db)
  const key = keyOf(run)
  const now = Date.now()
  const slot = memo.slots.get(name)
  if (slot && slot.key === key && (slot.until === null || now < slot.until)) return slot.value as T
  const loadKey = `${name}@${key}`
  const pending = memo.loads.get(loadKey)
  if (pending) return pending as Promise<T>
  const read = load(run).then(value => {
    const current = memo.slots.get(name)
    // A slow load for an older run never replaces a newer one.
    if (!current || current.key === key || (current.run ?? -Infinity) <= (run ?? -Infinity)) memo.slots.set(name, { key, run, value, until: null })
    return value
  }, error => {
    const kept = memo.slots.get(name)
    if (!kept) throw error
    console.error(`aggregates: ${name} unavailable for run ${when(run)}; serving the previous copy.`, message(error))
    memo.slots.set(name, { ...kept, key, until: Date.now() + RETRY_MS })
    return kept.value as T
  }).finally(() => { if (memo.loads.get(loadKey) === read) memo.loads.delete(loadKey) })
  memo.loads.set(loadKey, read)
  return read
}
