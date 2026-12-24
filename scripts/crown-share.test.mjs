import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { runInNewContext } from 'node:vm'
import { createHash, timingSafeEqual } from 'node:crypto'
import test from 'node:test'
import ts from 'typescript'
import sharp from 'sharp'

// RM20616 crown shares (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"; board output/crown-x-share-boards-20261219/boards/x_round2.png).
// D2: the link card of a venue with a Maître d’ pick shows a public meal photo of the pick itself, full bleed, or the crown
// side when no meal shows it (never Google's room or another dish). L3: a ?src=crown visit shows the pick under
// "+ Post a meal here" on the first screen.

const PAGE = 'app/[locale]/places/[slug]/page.tsx'
const CARD = 'app/[locale]/places/[slug]/opengraph-image.tsx'

// Real server modules in fixture mode; any provider client or fetch fails the test. `next/og` records what is drawn.
function lane(overrides = {}, firestore = null, cached = fn => fn, stubs = {}) {
  const env = { NODE_ENV: 'development', MAKAN_WEBSITE_FIXTURES: '1', ...overrides }
  const cache = new Map(), attempted = [], drawn = []
  const reject = name => () => { attempted.push(name); throw new Error(`Forbidden fixture provider: ${name}`) }
  class ForbiddenClient { constructor() { attempted.push('provider constructor'); throw new Error('Forbidden fixture client') } }
  class ImageResponse extends Response {
    constructor(element) { super(null); drawn.push(element); return renderPng() }
  }
  let png = null
  const renderPng = () => new Response(png, { status: 200, headers: { 'content-type': 'image/png', 'cache-control': 'public, immutable, max-age=31536000' } })
  function load(relative) {
    let file = resolve(relative)
    if (!existsSync(file)) file += '.ts'
    if (cache.has(file)) return cache.get(file)
    if (file.endsWith('.json')) { const json = JSON.parse(readFileSync(file, 'utf8')); return { ...json, default: json } }
    const exports = {}
    cache.set(file, exports)
    const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
    runInNewContext(code, {
      exports, process: { env, cwd: () => process.cwd() }, Buffer, URL, URLSearchParams, Request, Response, Headers,
      console: { warn() {}, error() {}, log() {} }, fetch: reject('fetch'), setTimeout, clearTimeout,
      require(id) {
        if (stubs[id]) return stubs[id]
        if (id === 'server-only') return {}
        if (id === 'node:crypto' || id === 'crypto') return { createHash, timingSafeEqual, default: { createHash, timingSafeEqual } }
        if (id === 'node:path') return { join: (...parts) => resolve(...parts) }
        if (id === 'node:fs/promises') return { readFile: async path => readFileSync(path) }
        if (id === 'next/cache') return { unstable_cache: cached }
        if (id === 'next/headers') return { headers: async () => new Headers() }
        if (id === 'next/server') return { NextResponse: Response }
        if (id === 'next/og') return { ImageResponse }
        if (id === '../../_social-image') return { createDecisionSocialImage: () => renderPng() }
        if (id === 'sharp') return { default: sharp }
        if (id === '@/lib/firebase-admin' && firestore) return { getDb: () => firestore }
        if (id === 'firebase-admin/app') return Object.fromEntries(['initializeApp', 'getApps', 'cert', 'applicationDefault'].map(name => [name, reject(name)]))
        if (id === 'firebase-admin/firestore') return { Firestore: ForbiddenClient, getFirestore: reject('getFirestore'), Timestamp: class {} }
        if (id === 'google-auth-library') return { GoogleAuth: ForbiddenClient, JWT: ForbiddenClient }
        if (id === '@vercel/oidc') return { getVercelOidcToken: reject('OIDC') }
        if (id === 'googleapis') return { google: { auth: { GoogleAuth: ForbiddenClient } } }
        if (id === 'resend') return { Resend: ForbiddenClient }
        if (id === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'fragment' }
        if (id === 'react') return { cache: fn => fn }
        if (id === 'next/navigation') return { redirect: reject('unexpected redirect'), notFound: reject('unexpected notFound') }
        if (id === 'next-intl/server') return { getTranslations: async () => key => key, setRequestLocale() {} }
        if (id === 'next/image' || id === 'next/link' || id.startsWith('@/components/')) return {}
        if (id.startsWith('@/')) return load(id.slice(2))
        if (id.startsWith('.')) return load(resolve(dirname(file), id))
        throw new Error(`Unexpected import: ${id} in ${relative}`)
      },
    }, { filename: relative })
    return exports
  }
  return { load, attempted, drawn, async ready() { png = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#FFF8EF' } }).png().toBuffer() } }
}

/** Every element in a drawn tree, depth first. */
function* walk(node) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { for (const n of node) yield* walk(n); return }
  yield node
  yield* walk(node.props?.children)
}
const text = tree => [...walk(tree)].flatMap(n => [n.props?.children].flat().filter(c => typeof c === 'string')).join(' ')
const images = tree => [...walk(tree)].filter(n => n.type === 'img')

test('D2: a venue whose public meal shows the pick gets that photo full bleed, with the card\'s existing words', async () => {
  const run = lane(); await run.ready()
  const route = run.load(CARD)
  const res = await route.default({ params: Promise.resolve({ locale: 'en', slug: 'kendal-street-kitchen-f10001' }) })
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
  assert.match(res.headers.get('cache-control'), /^public, max-age=\d+, s-maxage=\d+, no-transform$/)
  assert.equal(run.drawn.length, 1)
  const tree = run.drawn[0], imgs = images(tree)
  const photo = imgs.find(i => i.props.width === 1200)
  assert.ok(photo, 'the photo fills the 1200 px card')
  assert.match(photo.props.src, /^data:image\/jpeg;base64,/)
  // the photo is the prawns meal linked to the pick, cropped to the whole card
  const meta = await sharp(Buffer.from(photo.props.src.split(',')[1], 'base64')).metadata()
  assert.deepEqual([meta.width, meta.height], [1200, 630])
  const words = text(tree)
  for (const w of ['What to order here', 'Harissa prawns', 'Kendal Street Kitchen', 'makanofficial.com']) assert.ok(words.includes(w), w)
  assert.ok(!images(tree).some(i => i.props.width === 560), 'no half-card photo')
  assert.deepEqual(run.attempted, [])
})

test('D2: with no public meal of the pick the card keeps its crown side, and never takes Google\'s or the newest meal\'s photo', async () => {
  const run = lane({ MAKAN_WEBSITE_FIXTURE_STATE: 'maitred-no-photo' }); await run.ready()
  const route = run.load(CARD)
  await route.default({ params: Promise.resolve({ locale: 'en', slug: 'kendal-street-kitchen-f10001' }) })
  const tree = run.drawn[0]
  assert.ok(!images(tree).some(i => /^data:image\/jpeg/.test(i.props.src)), 'no photo on the card')
  assert.ok(images(tree).some(i => i.props.width === 320 && /^data:image\/svg\+xml/.test(i.props.src)), 'the crown fills the left side')
  assert.ok(text(tree).includes('Harissa prawns'))
  assert.deepEqual(run.attempted, [])
})

test('a page with only a Makan pick that is not indexed asks for no Google photo on its share card', async () => {
  const asked = async ({ meals = 0, makanPick = { name: 'Sate Ayam' }, matchups = 0 }) => {
    let photos = 0
    const row = { placeId: 'P1', matchups, rank: null, cityRank: null }
    const run = lane({}, null, fn => fn, {
      '@/lib/place-directory': { getDirectoryPlace: async () => ({ placeId: 'P1', slug: 'warung-abcdef', name: 'Warung', where: null, meals: [], publicMealCount: meals, indexable: meals > 0 }) },
      '@/lib/eat-standings': { getEatStandings: async () => ({ all: matchups ? [row] : [], cities: [] }) },
      '@/lib/maitred': { getMaitredStateAt: async () => ({ status: 'vacant' }), MAITRED_PUBLIC_MAX_AGE_MS: 300000 },
      '@/lib/makan-pick-source': { getMakanPick: async () => makanPick },
      '@/lib/place-photo': { getPlacePhoto: async () => { photos++; return null } },
    }); await run.ready()
    const card = await run.load(CARD).default({ params: Promise.resolve({ locale: 'en', slug: 'warung-abcdef' }) })
    assert.equal(card.headers.get('content-type'), 'image/jpeg')
    return photos
  }
  assert.equal(await asked({}), 0)
  assert.equal(await asked({ makanPick: null }), 1, 'no pick: as before')
  assert.equal(await asked({ meals: 3 }), 1, 'public meals: as before')
  assert.equal(await asked({ matchups: 2 }), 1, 'an indexed page keeps its photo')
})

test('D2: the Bahasa card uses the existing Bahasa eyebrow', async () => {
  const run = lane(); await run.ready()
  await run.load(CARD).default({ params: Promise.resolve({ locale: 'id', slug: 'kendal-street-kitchen-f10001' }) })
  const id = JSON.parse(readFileSync('messages/id.json', 'utf8')).SharePages.whatToOrder
  assert.ok(text(run.drawn[0]).includes(id))
})

test('pick photo: names compare without case, spacing or punctuation, and an empty name never matches', () => {
  const { sameDish } = lane().load('lib/pick-photo.ts')
  assert.equal(sameDish('Thai sea bass fillet, steamed with chilli and lemongrass', 'thai sea bass fillet steamed with chilli and lemongrass'), true)
  assert.equal(sameDish('NASI  GORENG', 'Nasi goreng'), true)
  assert.equal(sameDish('Sea bass', 'Thai sea bass fillet, steamed with chilli and lemongrass'), false)
  assert.equal(sameDish('', ''), false)
  assert.equal(sameDish(undefined, 'x'), false)
})

// A Firestore stand-in for the production path: dishMemberships/{mealId} and meals/{mealId}, through getAll with a field mask.
function store(docs) {
  const reads = []
  return { reads, doc: path => ({ path }), async getAll(...refs) {
    const opts = typeof refs.at(-1)?.fieldMask === 'object' ? refs.pop() : null
    reads.push({ paths: refs.map(r => r.path), fieldMask: opts ? [...opts.fieldMask] : undefined })
    return refs.map(r => ({ data: () => docs[r.path] }))
  } }
}
const venue = { placeId: 'P1', meals: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }] }
const link = (over = {}) => ({ uid: 'u1', placeId: 'P1', name: 'Thai sea bass fillet', ...over })

test('pick photo: only a live, venue-bound, non-drink link by the meal\'s own author that names the pick counts', async () => {
  const cases = [
    [{ 'dishMemberships/m2': link(), 'meals/m2': { userID: 'u1' } }, 'm2'],
    [{ 'dishMemberships/m1': link({ placeId: 'OTHER' }), 'meals/m1': { userID: 'u1' } }, null],
    [{ 'dishMemberships/m1': link({ retracting: true }), 'meals/m1': { userID: 'u1' } }, null],
    [{ 'dishMemberships/m1': link({ dishIsDrink: true }), 'meals/m1': { userID: 'u1' } }, null],
    [{ 'dishMemberships/m1': link({ name: 'Sea bass' }), 'meals/m1': { userID: 'u1' } }, null],
    [{ 'dishMemberships/m1': link(), 'meals/m1': { userID: 'someone-else' } }, null],
    // the newest that passes wins, after one whose author does not match
    [{ 'dishMemberships/m1': link(), 'meals/m1': { userID: 'x' }, 'dishMemberships/m3': link(), 'meals/m3': { uid: 'u1' } }, 'm3'],
  ]
  for (const [docs, want] of cases) {
    const db = store(docs)
    const { pickMealId } = lane({ MAKAN_WEBSITE_FIXTURES: '' }, db).load('lib/pick-photo.ts')
    assert.equal(await pickMealId(venue, 'THAI SEA BASS FILLET'), want, JSON.stringify(docs))
    // one batch of links for the page's meals, then authors only for the links that name the pick
    assert.deepEqual(db.reads[0].paths, ['dishMemberships/m1', 'dishMemberships/m2', 'dishMemberships/m3'])
    assert.deepEqual(db.reads[0].fieldMask, ['uid', 'placeId', 'name', 'retracting', 'dishIsDrink'])
    assert.ok(db.reads.length <= 2)
    if (db.reads[1]) assert.deepEqual(db.reads[1].fieldMask, ['userID', 'uid'])
  }
})

test('pick photo: no meals, no pick or a failed read reads nothing more and falls back', async () => {
  const db = store({})
  const { pickMealId } = lane({ MAKAN_WEBSITE_FIXTURES: '' }, db).load('lib/pick-photo.ts')
  assert.equal(await pickMealId({ placeId: 'P1', meals: [] }, 'x'), null)
  assert.equal(await pickMealId(venue, '  '), null)
  assert.equal(db.reads.length, 0)
  const broken = { doc: path => ({ path }), async getAll() { throw new Error('unavailable') } }
  const { pickMealId: again } = lane({ MAKAN_WEBSITE_FIXTURES: '' }, broken).load('lib/pick-photo.ts')
  assert.equal(await again(venue, 'Thai sea bass fillet'), null)
})

test('page card photo: kept five minutes per dish and set of meals, so a withdrawn meal asks again', async () => {
  const db = store({ 'dishMemberships/m2': link(), 'meals/m2': { userID: 'u1' } }), keys = []
  const run = lane({ MAKAN_WEBSITE_FIXTURES: '' }, db, (fn, key, opts) => { keys.push([key.join('|'), opts.revalidate]); return fn })
  const { dishPhotoMealId } = run.load('lib/pick-photo.ts')
  assert.equal(await dishPhotoMealId(venue, 'Thai sea bass fillet'), 'm2')
  assert.equal(await dishPhotoMealId({ placeId: 'P1', meals: [{ id: 'm1' }] }, 'Thai sea bass fillet'), null)
  assert.deepEqual(keys, [['place-dish-photo-v1|P1|Thai sea bass fillet|m1|m2|m3', 300], ['place-dish-photo-v1|P1|Thai sea bass fillet|m1', 300]])
  assert.equal(await dishPhotoMealId({ placeId: 'P1', meals: [] }, 'Thai sea bass fillet'), null)
  assert.equal(keys.length, 2, 'no meals, no lookup')
})

test('the page script marks a table visit, and nothing else', () => {
  const source = readFileSync(PAGE, 'utf8')
  const script = /__html: "(\(function\(\)\{.*?\}\)\(\))"/.exec(source)[1]
  for (const [search, want] of [['?src=table', 'table'], ['?src=table&utm=1', 'table'], ['?src=crown', null], ['?src=x', null], ['', null]]) {
    const attrs = {}
    runInNewContext(script, { URLSearchParams, location: { search }, document: { currentScript: { parentElement: { setAttribute: (k, v) => { attrs[k] = v } } } } })
    assert.equal(attrs['data-scan'] ?? null, want, search)
  }
})

test('L3: a crown link opens on the pick, because the one card is on the first screen for everyone (22 Dec 2026)', () => {
  const source = readFileSync(PAGE, 'utf8'), css = readFileSync('components/site/site.css', 'utf8')
  assert.equal(source.split('<PlaceDishCard').length - 1, 1)
  assert(source.indexOf('<h1') < source.indexOf('<PlaceDishCard') && source.indexOf('<PlaceDishCard') < source.indexOf('className="btns pk-visit"'))
  assert.doesNotMatch(css, /data-scan='crown'/)
})

test('a table visit keeps the dish and the ask on the first screen: no photo, no crown line, no card without a dish', () => {
  const css = readFileSync('components/site/site.css', 'utf8')
  const hidden = /((?:\.sx\[data-scan='table'\] [^,{]+,\n)+\.sx\[data-scan='table'\] [^,{]+) \{ display: none \}/.exec(css)[1]
  for (const part of ['.pk-visit', '.pk-photo', '.pk-open', '.pk-dish[data-no-dish]', '.pk-stand', '.pk-duo']) assert(hidden.includes(part), part)
  assert.match(css, /\.sx\[data-scan='table'\] \.pk-dish\[data-held\] \{ box-shadow: inset 0 0 0 2px #FF9932 \}/)
})
