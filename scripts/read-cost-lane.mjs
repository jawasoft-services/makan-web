import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { createRequire } from 'node:module'
import ts from 'typescript'

// RM20616 read cost (16 Dec 2026): the website's real readers and hourly cron against an in-memory Firestore
// seeded at production's sizes (16 Dec counts: 849 restaurants, 5,890 meals, 721 users, 435 Maître d' standings,
// 208 Eat evidence totals). It bills reads as Firestore does: one per document a query or a lookup returns, one
// for a query that returns none, one per 1,000 index entries counted. Places lookups and fetch are stubbed out
// (they are not Firestore). `cache: 'miss'` runs `unstable_cache` as production behaved from 11 Dec, never
// hitting; `cache: 'hit'` keeps every entry, as designed. `root` points the lane at another checkout.
const require = createRequire(import.meta.url)

export const SIZES = { restaurants: 849, withMeals: 730, meals: 5890, users: 721, standings: 435, holders: 40, evidence: 208 }
export const DAY = 24 * 60 * 60 * 1000

// `from`: another lane whose data, clock and Timestamp this one shares, as a second server process would.
export function lane({ root = process.cwd(), cache = 'miss', start = Date.UTC(2026, 11, 16, 12, 5), from = null } = {}) {
  const clock = from?.clock ?? { now: start }
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [clock.now])) } static now() { return clock.now } }
  const Timestamp = from?.Timestamp ?? class Timestamp {
    constructor(ms) { this.ms = ms }
    static now() { return new Timestamp(clock.now) }
    static fromMillis(ms) { return new Timestamp(ms) }
    toMillis() { return this.ms }
    toDate() { return new Date(this.ms) }
  }
  const data = from?.data ?? new Map()
  const bill = { total: 0, by: new Map() }
  const charge = (path, n) => {
    const top = path.split('/')[0]
    bill.total += n
    bill.by.set(top, (bill.by.get(top) ?? 0) + n)
  }
  const pick = (value, mask) => mask ? Object.fromEntries(mask.filter(key => value[key] !== undefined).map(key => [key, value[key]])) : value
  const snap = (path, value, mask) => ({ id: path.split('/').at(-1), ref: ref(path), exists: value !== undefined, data: () => value === undefined ? undefined : pick(value, mask) })
  // `failures`: document or collection paths whose reads throw, as an unavailable Firestore would.
  const failures = new Set()
  const fail = path => { if (failures.has(path) || failures.has(path.split('/').slice(0, -1).join('/'))) throw new Error(`read-cost lane: ${path} unavailable`) }
  const ref = path => ({ path, id: path.split('/').at(-1), get: async () => { fail(path); charge(path, 1); return snap(path, data.get(path)) }, collection: name => query(`${path}/${name}`) })
  const order = (x, y) => x < y ? -1 : x > y ? 1 : 0
  const valueOf = v => v instanceof Timestamp ? v.ms : v
  function query(path, filters = [], mask = null, sort = null, limit = Infinity) {
    const next = patch => query(patch.path ?? path, patch.filters ?? filters, patch.mask ?? mask, patch.sort ?? sort, patch.limit ?? limit)
    const rows = () => {
      let out = [...data].filter(([key]) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/'))
        .filter(([, value]) => filters.every(([field, op, expected]) => {
          const actual = valueOf(value[field])
          if (op === '==') return actual === valueOf(expected)
          if (op === 'in') return expected.includes(actual)
          if (op === '>=') return actual !== undefined && actual >= valueOf(expected)
          throw new Error(`Unsupported operator ${op}`)
        }))
      if (sort) out = out.filter(([, v]) => v[sort[0]] !== undefined).sort((a, b) => (sort[1] === 'desc' ? -1 : 1) * order(valueOf(a[1][sort[0]]), valueOf(b[1][sort[0]])))
      return out.slice(0, limit)
    }
    return {
      path, doc: id => ref(`${path}/${id}`),
      select: (...fields) => next({ mask: fields }),
      where: (field, op, value) => next({ filters: [...filters, [field, op, value]] }),
      orderBy: (field, direction = 'asc') => next({ sort: [field, direction] }),
      limit: n => next({ limit: n }),
      count: () => ({ get: async () => { const n = rows().length; charge(path, Math.max(1, Math.ceil(n / 1000))); return { data: () => ({ count: n }) } } }),
      get: async () => {
        if (failures.has(path)) throw new Error(`read-cost lane: ${path} unavailable`)
        const found = rows()
        charge(path, Math.max(1, found.length))
        const docs = found.map(([key, value]) => snap(key, value, mask))
        return { docs, size: docs.length, empty: !docs.length }
      },
    }
  }
  const db = {
    collection: path => query(path), doc: path => ref(path),
    getAll: async (...refs) => {
      const options = refs.at(-1)?.fieldMask ? refs.pop() : null
      for (const r of refs) fail(r.path)
      for (const r of refs) charge(r.path, 1)
      return refs.map(r => snap(r.path, data.get(r.path), options?.fieldMask))
    },
    bulkWriter() {
      const queue = []
      return { onWriteError() {}, set: (r, v) => new Promise(done => queue.push(() => { data.set(r.path, v); done() })),
        delete: r => new Promise(done => queue.push(() => { data.delete(r.path); done() })),
        async close() { writes.count += queue.length; for (const task of queue.splice(0)) task() } }
    },
  }
  const writes = { count: 0 }

  const modules = new Map()
  let requestMemo = new Map()
  const unstableEntries = new Map()
  function unstable_cache(fn, keys, options = {}) {
    if (cache === 'miss') return (...args) => fn(...args)
    return (...args) => {
      const key = JSON.stringify([keys, args])
      const hit = unstableEntries.get(key)
      if (hit && clock.now - hit.at < (options.revalidate ?? Infinity) * 1000) return hit.value
      const value = fn(...args).catch(error => { unstableEntries.delete(key); throw error })
      unstableEntries.set(key, { at: clock.now, value })
      return value
    }
  }
  const realReact = require('react')
  const stubs = {
    'server-only': {},
    'next/cache': { unstable_cache },
    'next/server': () => require('next/server'),
    'firebase-admin/firestore': { Timestamp, FieldValue: { serverTimestamp: () => new Timestamp(clock.now) } },
    '@/lib/firebase-admin': { getDb: () => db },
    '@/lib/place-photo': { getPlacePhoto: async () => null },
    '@/lib/place-city': { getPlaceSeed: () => undefined, hasSeededWhere: () => false, isFoodVenue: () => true, placeLabel: () => null, getPlaceWhere: async () => new Map() },
    react: { ...realReact, cache: fn => (...args) => { const key = JSON.stringify(args); if (!requestMemo.has(fn)) requestMemo.set(fn, new Map()); const memo = requestMemo.get(fn); if (!memo.has(key)) memo.set(key, fn(...args)); return memo.get(key) } },
  }
  function load(relative) {
    let file = resolve(root, relative)
    for (const candidate of [file, `${file}.ts`, `${file}.tsx`]) if (existsSync(candidate) && !candidate.endsWith('/')) { file = candidate; break }
    if (modules.has(file)) return modules.get(file)
    const exports = {}; modules.set(file, exports)
    if (file.endsWith('.json')) { Object.assign(exports, { default: JSON.parse(readFileSync(file, 'utf8')) }); return exports }
    const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
    const requireModule = id => {
      if (id in stubs) return typeof stubs[id] === 'function' ? stubs[id]() : stubs[id]
      if (id.startsWith('node:')) return require(id)
      if (id.startsWith('@/')) return load(id.slice(2))
      if (id.startsWith('.')) return load(resolve(dirname(file), id))
      throw new Error(`read-cost lane: unexpected module ${id}`)
    }
    const quiet = process.env.LANE_LOG ? console : { log() {}, warn() {}, error() {} }
    new Function('exports', 'require', 'fetch', 'Date', 'console', 'process', code)(exports, requireModule,
      () => { throw new Error('read-cost lane: no network') }, ClockDate, quiet, { env: { NODE_ENV: 'production', CRON_SECRET: 'lane-secret' }, cwd: () => root })
    return exports
  }

  /** Reads billed while `work` runs, by top-level collection. */
  async function measure(work) {
    const before = { total: bill.total, by: new Map(bill.by) }
    requestMemo = new Map()
    await work()
    const by = {}
    for (const [key, n] of bill.by) if (n - (before.by.get(key) ?? 0)) by[key] = n - (before.by.get(key) ?? 0)
    return { total: bill.total - before.total, by }
  }
  return { data, db, clock, Timestamp, load, measure, writes, failures, seed: () => seed(data, Timestamp, start) }
}

/** Production-sized data, deterministic. */
function seed(data, Timestamp, now) {
  const storage = id => `https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2F${id}.jpg?alt=media`
  const placeId = i => `ChIJplace${String(i).padStart(5, '0')}`
  for (let i = 0; i < SIZES.restaurants; i++) {
    data.set(`restaurants/${placeId(i)}`, { displayName: `Venue ${i}`, publicMealCount: i < SIZES.withMeals ? 8 : 0, state: i % 97 === 0 ? 'tombstone' : 'active',
      latitude: -8.6 + i / 10000, longitude: 115.1 + i / 10000, cuisine: { categories: [{ label: 'Balinese' }] } })
  }
  for (let u = 0; u < SIZES.users; u++) {
    data.set(`users/u${u}`, { name: `Diner ${u}`, username: `diner_${u}`, accountStatus: 'active', publicProfile: true })
    data.set(`users/u${u}/private/age`, { birthYear: 1990 })
  }
  for (let m = 0; m < SIZES.meals; m++) {
    const id = `meal${String(m).padStart(5, '0')}`
    data.set(`meals/${id}`, { placeProviderId: placeId(m % SIZES.withMeals), locationName: `Venue ${m % SIZES.withMeals}`, userID: `u${m % SIZES.users}`,
      isPublic: m % 5 !== 0, moderationStatus: 'active', imageURL: storage(id), thumbnailUrl: storage(`${id}-t`), caption: `Grilled dish number ${m}`,
      mealType: 'Dinner', isRestaurantTagged: true, createdAt: new Timestamp(now - (SIZES.meals - m) * 60 * 60 * 1000) })
  }
  for (let e = 0; e < SIZES.evidence; e++) data.set(`eatEvidenceAggregateState/${placeId(e)}`, { eat: 8 + (e % 7), yeet: 3, tie: 1 })
  data.set('maitredFeature/current', { enabled: true })
  for (let s = 0; s < SIZES.standings; s++) {
    const held = s < SIZES.holders
    data.set(`maitredStanding/${placeId(s)}`, { canonicalPlaceId: placeId(s), activeGenerationId: 'g1', outcome: held ? 'retained' : 'vacant', holderUid: held ? `u${s}` : null })
    if (held) data.set(`maitredMenus/${placeId(s)}`, { always: 'Nasi campur', uid: `u${s}` })
  }
  return { placeId }
}
