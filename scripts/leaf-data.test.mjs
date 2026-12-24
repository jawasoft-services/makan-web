import assert from 'node:assert/strict'
import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

// The account fields and the meal id pattern, read from their source files so the lane follows them.
const constant = (file, name) => runInNewContext(readFileSync(resolve(file), 'utf8').match(new RegExp(`^(?:export )?const ${name} = (.+)$`, "m"))[1])
const USER_FIELDS = constant('lib/public-profile-data.ts', 'USER_FIELDS')
const AGE_FIELDS = constant('lib/public-profile-data.ts', 'AGE_FIELDS')
const MEAL_ID = constant('lib/shared-meal-data.ts', 'MEAL_ID')

// Exercise the real route/loader exports with an in-memory provider. No Firebase,
// email, Places or network client is constructed. React's request-cache adapter
// is reset explicitly between simulated requests; Next's route policy is checked
// separately, not claimed as browser/cache integration coverage.
function lane() {
  const state = {
    meals: new Map(), invites: new Map(), links: new Map(), restaurants: new Map(), users: new Map(),
    // any other document by its full path (an age record, a deletion fence)
    docs: new Map(),
    index: [], failures: new Set(), reads: [], indexReads: 0,
  }
  const modules = new Map()
  const dataCache = new Map()
  let requestCache = new Map()
  const forbidden = name => { throw new Error(`Forbidden leaf-test dependency: ${name}`) }
  const snapshot = (id, data) => ({ id, exists: data !== undefined, data: () => data })
  const read = (collection, id) => {
    state.reads.push({ collection, id })
    if (state.failures.has(collection)) throw new Error('Synthetic provider failure')
    const rows = state[collection === 'tableInvites' ? 'invites' : collection === 'claimLinks' ? 'links' : collection]
    return id === undefined
      ? { docs: [...rows].map(([key, value]) => snapshot(key, value)), empty: rows.size === 0 }
      : snapshot(id, rows.get(id))
  }
  const readPath = path => {
    const parts = path.split('/')
    if (parts.length === 2 && ['meals', 'tableInvites', 'claimLinks', 'restaurants', 'users'].includes(parts[0])) return read(parts[0], parts[1])
    state.reads.push({ collection: parts[0], id: parts[1], path })
    if (state.failures.has(parts[0])) throw new Error('Synthetic provider failure')
    return snapshot(parts.at(-1), state.docs.get(path))
  }
  const db = {
    doc(path) { return { path, get: async () => readPath(path) } },
    async getAll(...refs) {
      const options = refs.pop()
      // the meal page's account gate reads only the public-page fields (security audit, 30 Nov 2026)
      assert.deepEqual([...options.fieldMask], [...USER_FIELDS, ...AGE_FIELDS, 'enabled'])
      return Promise.all(refs.map(async ref => {
        const snap = await ref.get()
        const data = snap.exists ? Object.fromEntries(Object.entries(snap.data()).filter(([key]) => options.fieldMask.includes(key))) : undefined
        return snapshot(snap.id, data)
      }))
    },
    collection(collection) {
      if (collection === 'businesses') return { where: () => ({ select: () => ({ limit: () => ({ get: async () => ({ empty: true }) }) }) }) }
      return { doc: id => ({ get: async () => read(collection, id) }), select: () => ({ get: async () => read(collection) }) }
    },
  }
  class TestResponse extends Response {
    static json(body, init) { return new TestResponse(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json', ...init?.headers } }) }
  }
  function load(relative) {
    if (modules.has(relative)) return modules.get(relative)
    const exports = {}
    modules.set(relative, exports)
    const code = ts.transpileModule(readFileSync(resolve(relative), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText
    runInNewContext(code, {
      exports, Buffer, URL, URLSearchParams, Request, Response,
      console: { error() {}, warn() {} }, fetch: () => forbidden('fetch'),
      require(id) {
        if (id === 'server-only') return {}
        if (id === 'node:crypto') return { createHash, timingSafeEqual, default: { createHash, timingSafeEqual } }
        if (id === 'next/server') return { NextResponse: TestResponse }
        if (id === '@/lib/firebase-admin') return { getDb: () => db }
        if (id === '@/lib/website-fixtures') return { WEBSITE_FIXTURES: false }
        if (id === '@/lib/rate-limit') return { rateLimited: () => false }
        if (id === '@/lib/api-validation') return { ALLOWED_ORIGINS: [], isAllowedOrigin: () => true, parseSafeJson: request => request.json() }
        if (id === '@/lib/place-directory') return {
          getPlaceIndex: async () => { state.indexReads++; return state.index },
          getDirectoryPlaceById: async () => null,
          getPickedPlaceId: async () => null,
        }
        if (id === '@/lib/claim-search') return load('lib/claim-search.ts')
        if (id === '@/lib/venue-name') return load('lib/venue-name.ts')
        if (id === '@/lib/claim-join') return load('lib/claim-join.ts')
        if (id === '@/lib/photo') return load('lib/photo.ts')
        if (id === '@/lib/table-invite') return load('lib/table-invite.ts')
        if (id === '@/lib/public-meal') return load('lib/public-meal.ts')
        if (id === '@/lib/profile-visibility') return load('lib/profile-visibility.ts')
        if (id === '@/lib/public-profile-data') return { USER_FIELDS, AGE_FIELDS }
        if (id === '@/lib/shared-meal-data') return { isSharedMealId: value => typeof value === 'string' && MEAL_ID.test(value) }
        if (id === '@/i18n/paths') return { localizePath: (locale, path) => locale === 'id' ? `/id${path}` : path }
        if (id === 'react') return { cache: fn => (...args) => {
          if (!requestCache.has(fn)) requestCache.set(fn, new Map())
          const memo = requestCache.get(fn); const key = JSON.stringify(args)
          if (!memo.has(key)) memo.set(key, fn(...args))
          return memo.get(key)
        } }
        if (id === 'next/cache') return { unstable_cache: (fn, keyParts) => async (...args) => {
          const key = JSON.stringify([keyParts, args])
          if (dataCache.has(key)) return dataCache.get(key)
          const result = await fn(...args)
          dataCache.set(key, result)
          return result
        } }
        if (id === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }
        if (id === 'next/navigation') return { redirect: path => { throw new Error(`REDIRECT:${path}`) } }
        if (id === 'next-intl/server') return { getTranslations: async () => key => key, setRequestLocale() {} }
        if (id === 'next/image' || id === 'next/link' || id.startsWith('@/components/')) return { default: id }
        return forbidden(id)
      },
    }, { filename: relative })
    return exports
  }
  return { state, load, nextRequest: () => { requestCache = new Map() } }
}

const mealPath = 'app/[locale]/meal/[id]/page.tsx'
const mealProps = { params: Promise.resolve({ id: 'public-meal', locale: 'en' }) }
const publicMeal = { isPublic: true, moderationStatus: 'active', username: 'meal_person', caption: 'PUBLIC MEAL SENTINEL', imageURL: 'https://firebasestorage.googleapis.com/public.jpg' }

test('meal page and metadata share one current read; the next request hides a newly private meal', async () => {
  const run = lane(); run.state.meals.set('public-meal', publicMeal)
  const route = run.load(mealPath)
  assert.equal(route.dynamic, 'force-dynamic')
  const [metadata, body] = await Promise.all([route.generateMetadata(mealProps), route.default(mealProps)])
  assert.equal(metadata.description, publicMeal.caption)
  assert.match(JSON.stringify(body), /PUBLIC MEAL SENTINEL/)
  // Website photo protection (Devon, 2 Dec 2026): the photo by meal id through /api/photo, in the page and its preview;
  // the original's Storage address is in neither, and the meal page is kept out of search results.
  assert.match(JSON.stringify(body), /\/api\/photo\/public-meal\/720/)
  assert.equal(JSON.stringify(metadata.openGraph.images), JSON.stringify([{ url: 'https://www.makanofficial.com/api/photo/public-meal/720.jpg' }]))
  assert.equal(JSON.stringify(metadata.twitter.images), JSON.stringify(['https://www.makanofficial.com/api/photo/public-meal/720.jpg']))
  assert.doesNotMatch(JSON.stringify([metadata, body]), /firebasestorage|public\.jpg/)
  assert.equal(JSON.stringify(metadata.robots), JSON.stringify({ index: false, follow: true }))
  assert.equal(run.state.reads.filter(read => read.collection === 'meals').length, 1)
  run.state.meals.set('public-meal', { ...publicMeal, isPublic: false })
  run.nextRequest()
  assert.equal(JSON.stringify(await route.generateMetadata(mealProps)), '{}')
  await assert.rejects(route.default(mealProps), /REDIRECT:\//)
  assert.equal(run.state.reads.filter(read => read.collection === 'meals').length, 2)
})

test('deleted, moderated, draft and local meals never reach public metadata or page output', async () => {
  const run = lane(); const route = run.load(mealPath)
  const cases = [
    { isPublic: undefined }, { isPublic: null }, { isDeleted: true }, { deletedAt: '2026-11-07' },
    { isPublicDraft: true }, { isLocalDraft: true }, { isLocalOnly: true }, { storageScope: 'local_private' },
    { moderationStatus: 'removed' }, { moderationStatus: 'pending' },
  ]
  for (const change of cases) {
    run.state.meals.set('public-meal', { ...publicMeal, ...change }); run.nextRequest()
    assert.equal(JSON.stringify(await route.generateMetadata(mealProps)), '{}', JSON.stringify(change))
    await assert.rejects(route.default(mealProps), /REDIRECT:\//, JSON.stringify(change))
  }
})

test('meal read failures fail closed and recover on the next request', async () => {
  const run = lane(); run.state.meals.set('public-meal', publicMeal); run.state.failures.add('meals')
  const route = run.load(mealPath)
  assert.equal(JSON.stringify(await route.generateMetadata(mealProps)), '{}')
  await assert.rejects(route.default(mealProps), /REDIRECT:\//)
  run.state.failures.clear(); run.nextRequest()
  assert.equal((await route.generateMetadata(mealProps)).description, publicMeal.caption)
})

test('public meal bylines use the account\'s current chosen handle, never a saved one', async () => {
  for (const authorField of ['userID', 'uid']) {
    const run = lane()
    run.state.meals.set('public-meal', { ...publicMeal, [authorField]: 'author', username: undefined, userName: 'legacy_handle' })
    run.state.users.set('author', { username: '  current_handle  ', name: 'PRIVATE NAME', email: 'private@example.test' })
    const route = run.load(mealPath)
    const [metadata, body] = await Promise.all([route.generateMetadata(mealProps), route.default(mealProps)])
    assert.match(metadata.title, /^@current_handle/)
    assert.match(JSON.stringify(body), /@current_handle/)
    assert.doesNotMatch(JSON.stringify([metadata, body]), /legacy_handle|PRIVATE NAME|private@example/)
    assert.equal(run.state.reads.filter(read => read.collection === 'users' && !read.path).length, 1)
  }
})

// Security audit, 30 Nov 2026: the meal page checks its author as the v2 meal page and the profile page do.
test('a meal by an account that may not appear is unavailable, and the byline never falls back to a saved name', async () => {
  const meal = { ...publicMeal, userID: 'author', username: undefined, userName: 'legacy_handle' }
  const { createHash: hash } = await import('node:crypto')
  const fence = `accountDeletionFences/${hash('sha256').update('author').digest('hex')}`
  const hidden = [
    ['no account record', () => {}],
    ['banned', run => run.state.users.set('author', { username: 'author_handle', name: 'A', accountStatus: 'banned' })],
    ['spam', run => run.state.users.set('author', { username: 'author_handle', name: 'A', isSpam: true })],
    ['under the minimum age', run => { run.state.users.set('author', { username: 'author_handle', name: 'A' }); run.state.docs.set('users/author/private/age', { birthYear: 2020 }) }],
    ['being deleted', run => { run.state.users.set('author', { username: 'author_handle', name: 'A' }); run.state.docs.set(fence, { at: 1 }) }],
    ['account read fails', run => { run.state.users.set('author', { username: 'author_handle', name: 'A' }); run.state.failures.add('users') }],
  ]
  for (const [why, setup] of hidden) {
    const run = lane(); run.state.meals.set('public-meal', meal); setup(run)
    const route = run.load(mealPath)
    assert.equal(JSON.stringify(await route.generateMetadata(mealProps)), '{}', why)
    await assert.rejects(route.default(mealProps), /REDIRECT:\//, why)
  }
  for (const profile of [{ username: 'user_ab12cd34_x9y8z7', name: 'A' }, { username: '', name: 'A' }]) {   // an app-assigned placeholder, or none
    const run = lane(); run.state.meals.set('public-meal', meal); run.state.users.set('author', profile)
    const title = (await run.load(mealPath).generateMetadata(mealProps)).title
    assert.doesNotMatch(title, /@|legacy_handle|user_ab12cd34/)
  }
  // a meal tagged at a venue names its author only with "Let venues see my profile" on
  for (const [setting, named] of [[undefined, false], [{ enabled: false }, false], [{ enabled: true }, true]]) {
    const run = lane(); run.state.meals.set('public-meal', { ...meal, placeProviderId: 'place1' })
    run.state.users.set('author', { username: 'venue_diner', name: 'A' })
    if (setting) run.state.docs.set('users/author/maitredSettings/venueVisibility', setting)
    const title = (await run.load(mealPath).generateMetadata(mealProps)).title
    if (named) assert.match(title, /^@venue_diner/); else assert.doesNotMatch(title, /@|venue_diner|legacy_handle/)
  }
  // an ineligible meal never reads a profile
  const run = lane(); run.state.meals.set('public-meal', { ...meal, isLocalOnly: true })
  assert.equal(JSON.stringify(await run.load(mealPath).generateMetadata(mealProps)), '{}')
  assert.equal(run.state.reads.filter(read => read.collection === 'users').length, 0)
  // a made-up id is never read
  const bad = lane()
  assert.equal(JSON.stringify(await bad.load(mealPath).generateMetadata({ params: Promise.resolve({ id: 'x/../y', locale: 'en' }) })), '{}')
  assert.equal(bad.state.reads.length, 0)
})

const secret = 's'.repeat(43)
const OWN_PHOTO = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Users%2Fhost.jpg?alt=media&token=host-photo-token'
const invite = () => ({
  status: 'active', consentVersion: 2, tokenHash: createHash('sha256').update(secret).digest('hex'),
  hostDisplayName: 'HOST IDENTITY SENTINEL', hostAvatarUrl: 'https://example.test/private-avatar.jpg',
  expiresAt: { toMillis: () => Date.now() + 60_000, toDate: () => new Date(Date.now() + 60_000) },
})
const inviteRequest = (suppliedSecret = secret) => new Request('http://localhost/api/table-invite/preview', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ publicId: 'tableInvite1', secret: suppliedSecret }),
})

test('a meal with a story card shows it by meal id through /api/photo/card: no Storage address or token in the page or its preview', async () => {
  const CARD = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/ShareCards%2Fpublic-meal.jpg?alt=media&token=story-card-token'
  const run = lane(); run.state.meals.set('public-meal', { ...publicMeal, shareCardUrl: CARD })
  const route = run.load(mealPath)
  const [metadata, body] = await Promise.all([route.generateMetadata(mealProps), route.default(mealProps)])
  const address = 'https://www.makanofficial.com/api/photo/card/meal/public-meal/story.jpg'
  assert.equal(JSON.stringify(metadata.openGraph.images), JSON.stringify([{ url: address, width: 1080, height: 1920 }]))
  assert.equal(JSON.stringify(metadata.twitter.images), JSON.stringify([address]))
  assert.match(JSON.stringify(body), /"src":"\/api\/photo\/card\/meal\/public-meal\/story\.jpg"/)
  assert.doesNotMatch(JSON.stringify([metadata, body]), /firebasestorage|token|alt=media|ShareCards/)
  assert.equal(run.state.reads.filter(read => read.collection === 'meals').length, 1, 'no read is added for the card')
  // A stored card that is not one of Makan's own files, or that is the meal's own photo under another token, is not a
  // card: the page shows the photo, as a meal with none does.
  const PHOTO = CARD.replace('ShareCards%2Fpublic-meal.jpg', 'Meals%2Fpublic-meal.jpg')
  for (const shareCardUrl of ['https://example.com/card.jpg', CARD.replace('munchies-expo', 'another-project'), CARD.replace('https://', 'http://'), 'javascript:alert(1)', 7, PHOTO.replace('story-card-token', 'another')]) {
    const other = lane(); other.state.meals.set('public-meal', { ...publicMeal, imageURL: PHOTO, shareCardUrl })
    const page = other.load(mealPath)
    const [meta, html] = await Promise.all([page.generateMetadata(mealProps), page.default(mealProps)])
    assert.equal(JSON.stringify(meta.openGraph.images), JSON.stringify([{ url: 'https://www.makanofficial.com/api/photo/public-meal/720.jpg' }]), String(shareCardUrl))
    assert.doesNotMatch(JSON.stringify([meta, html]), /example\.com|another-project|javascript|\/api\/photo\/card/, String(shareCardUrl))
  }
})

test('only active table previews return host identity; every terminal state is redacted', async () => {
  const run = lane(); const { POST } = run.load('app/api/table-invite/preview/route.ts')
  run.state.invites.set('tableInvite1', invite())
  const active = await POST(inviteRequest())
  assert.match(active.headers.get('cache-control'), /private, no-store/)
  const activeBody = await active.json()
  assert.equal(activeBody.state, 'active'); assert.equal(activeBody.hostDisplayName, 'HOST IDENTITY SENTINEL')
  // 3 Dec 2026: a host photo that is not one of Makan's own files is not named at all (the page shows initials).
  assert.equal(activeBody.hostAvatarUrl, ''); assert.ok(activeBody.expiresAt)
  // One of Makan's own is named by the invite's public id on this site: no Storage address, no token, no secret.
  run.state.invites.set('tableInvite1', { ...invite(), hostAvatarUrl: OWN_PHOTO })
  const named = await (await POST(inviteRequest())).json()
  assert.equal(named.hostAvatarUrl, '/api/photo/x/table-host/tableInvite1/240')
  assert.doesNotMatch(JSON.stringify(named), new RegExp(`firebasestorage|token|alt=media|${secret}`))
  run.state.invites.set('tableInvite1', invite())
  for (const [change, expected] of [
    [{ status: 'revoked' }, 'revoked'], [{ status: 'full' }, 'full'], [{ status: 'other' }, 'invalid'],
    [{ consentVersion: 1 }, 'invalid'], [{ expiresAt: { toMillis: () => Date.now() - 1 } }, 'expired'],
    [{ expiresAt: undefined }, 'expired'],
  ]) {
    run.state.invites.set('tableInvite1', { ...invite(), ...change })
    const response = await POST(inviteRequest()); const value = await response.json()
    assert.deepEqual(value, { state: expected, hostDisplayName: '', hostAvatarUrl: '', expiresAt: null })
    assert.doesNotMatch(JSON.stringify(value), /SENTINEL|private-avatar/)
  }
})

test('wrong invite secrets remain redacted and failed reads can retry', async () => {
  const run = lane(); run.state.invites.set('tableInvite1', invite())
  const { POST } = run.load('app/api/table-invite/preview/route.ts')
  assert.deepEqual(await (await POST(inviteRequest('x'.repeat(43)))).json(), { state: 'invalid', hostDisplayName: '', hostAvatarUrl: '', expiresAt: null })
  run.state.failures.add('tableInvites')
  assert.equal((await POST(inviteRequest())).status, 503)
  run.state.failures.clear()
  assert.equal((await (await POST(inviteRequest())).json()).state, 'active')
})

const listed = { placeId: 'known-place', slug: 'known-place-abcdef', name: 'Known Kitchen', city: 'London', meals: 7 }

test('claim details retain the known public count when a restaurant projection is absent or invalid', async () => {
  for (const restaurant of [undefined, {}, { publicMealCount: -1 }, { publicMealCount: 1.5 }]) {
    const run = lane(); run.state.index = [listed]
    if (restaurant) run.state.restaurants.set(listed.placeId, restaurant)
    const venue = await run.load('lib/claim-link.ts').getClaimVenue(listed.slug)
    assert.equal(venue.mealCount, 7); assert.equal(venue.name, listed.name); assert.equal(venue.appLink, false)
    assert.equal(run.state.indexReads, 1)
  }
})

test('prepared claims retain their link behavior and prefer a valid restaurant count, including zero', async () => {
  for (const count of [0, 3]) {
    const run = lane(); run.state.index = [listed]
    run.state.links.set('prepared-abcdef', { placeId: listed.placeId, displayName: 'Prepared Kitchen', area: 'Prepared Area' })
    run.state.restaurants.set(listed.placeId, { displayName: 'Current Kitchen', publicMealCount: count })
    const venue = await run.load('lib/claim-link.ts').getClaimVenue('prepared-abcdef')
    assert.equal(venue.mealCount, count); assert.equal(venue.name, 'Current Kitchen'); assert.equal(venue.area, 'Prepared Area')
    assert.equal(venue.appLink, true); assert.equal(run.state.indexReads, 0)
  }
  const run = lane(); run.state.index = [listed]
  run.state.links.set('prepared-abcdef', { placeId: listed.placeId, displayName: 'Prepared Kitchen' })
  const venue = await run.load('lib/claim-link.ts').getClaimVenue('prepared-abcdef')
  assert.equal(venue.mealCount, 7); assert.equal(venue.appLink, true); assert.equal(venue.name, 'Prepared Kitchen')
})

test('prepared-source failure preserves directory search and retries without caching the failure', async () => {
  const run = lane(); run.state.index = [listed]; run.state.failures.add('claimLinks')
  const { getClaimSearchEntries } = run.load('lib/claim-venues.ts')
  const initial = await getClaimSearchEntries()
  assert.equal(initial.length, 1); assert.equal(initial[0].path, `/claim/${listed.slug}`)
  run.state.failures.clear()
  run.state.links.set('prepared-abcdef', { placeId: listed.placeId, displayName: 'Prepared Kitchen', area: 'London' })
  const recovered = await getClaimSearchEntries()
  assert.equal(recovered.length, 1); assert.equal(recovered[0].path, '/claim/prepared-abcdef')
  assert.equal(recovered[0].name, 'Prepared Kitchen')
  run.state.index.push({ ...listed, placeId: 'next-place', slug: 'next-place-fedcba', name: 'Next Kitchen' })
  assert.equal((await getClaimSearchEntries()).length, 2)
  assert.equal(run.state.reads.filter(read => read.collection === 'claimLinks').length, 2)
})
