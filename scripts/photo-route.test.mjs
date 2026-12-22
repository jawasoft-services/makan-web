import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { lane, MEAL, USER, PLACE, KEY, BUCKET, meal, user, fence, storage, card, cardRecord, getCard } from './share-v2-test-lane.mjs'

// Website photo protection (Devon, 2 Dec 2026): /api/photo/<mealId>/<width> and /api/photo/x/<kind>/<id>/<width>.
// The real routes, lookup and resize run against the fake Firestore of the Share v2 lane. The "original" is a
// picture made here and handed over by `state.fetch`; the network is never touched.
const sharp = createRequire(import.meta.url)('sharp')
const MEAL_ROUTE = 'app/api/photo/[id]/[width]/route.ts'
const SUBJECT_ROUTE = 'app/api/photo/x/[kind]/[id]/[width]/route.ts'
const ORIGINAL = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#ff9932' } }).jpeg().toBuffer()

/** A lane whose Storage answers with the picture above, recording every address asked for. */
function photos(options) {
  const run = lane(options)
  run.fetched = []
  run.state.fetch = async (url) => { run.fetched.push(String(url)); return new Response(ORIGINAL, { headers: { 'content-type': 'image/jpeg', 'content-length': String(ORIGINAL.length) } }) }
  return run
}
const request = (path, address = '192.0.2.10') => new Request(`https://www.makanofficial.com${path}`, { headers: { 'x-forwarded-for': address } })
const getMeal = (run, id, width, address, query = '') => run.load(MEAL_ROUTE).GET(request(`/api/photo/${id}/${width}${query}`, address), { params: Promise.resolve({ id, width }) })
const getSubject = (run, kind, id, width) => run.load(SUBJECT_ROUTE).GET(request(`/api/photo/x/${kind}/${id}/${width}`), { params: Promise.resolve({ kind, id, width }) })

/** Every answer of the photo routes: never a redirect, never an address to go to, never indexable. */
function assertNoWayOut(response, why) {
  assert.ok(response.status < 300 || response.status >= 400, `${why}: not a redirect (${response.status})`)
  assert.equal(response.headers.get('location'), null, `${why}: no Location`)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex', `${why}: noindex`)
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin', why)
}
async function assertRefused(response, status, why) {
  assertNoWayOut(response, why)
  assert.equal(response.status, status, why)
  assert.equal((await response.arrayBuffer()).byteLength, 0, `${why}: nothing in the body`)
}

test('a public meal by an account in good standing is served resized, as WebP, for up to 29 days, and never names its file', async () => {
  const run = photos()
  const response = await getMeal(run, MEAL, '480')
  assertNoWayOut(response, 'served')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/webp')
  assert.equal(response.headers.get('cache-control'), 'public, max-age=2419200, stale-while-revalidate=86400')
  const picture = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
  assert.equal(picture.format, 'webp'); assert.equal(picture.width, 480)
  assert.deepEqual(run.fetched, [storage], 'the server fetched the file; the browser was told nothing about it')
  assert.doesNotMatch(JSON.stringify([...response.headers]), /firebasestorage|photo\.jpg|token/)
  // The meal through a field mask, then its author's standing: 1 + 3 reads.
  assert.deepEqual(run.reads, [`meals/${MEAL}`, `users/${USER}`, `users/${USER}/private/age`, fence(USER)])
  assert.deepEqual(run.masks[0].mask.sort(), ['deletedAt', 'imageURL', 'isDeleted', 'isLocalDraft', 'isLocalOnly', 'isPublic', 'isPublicDraft', 'moderationStatus', 'storageScope', 'thumbnailUrl', 'uid', 'userID'])
  // Another size of the same photo, and another meal by the same author, read nothing about what is already known.
  run.reads.length = 0
  assert.equal((await getMeal(run, MEAL, '240')).status, 200)
  assert.deepEqual(run.reads, [])
  assert.equal((await getMeal(run, 'recent10', '240')).status, 200)
  assert.deepEqual(run.reads, ['meals/recent10'], "the author's standing is kept for ten minutes")
})

test('a photo has one address: anything with a query string is not a photo, so a script cannot make each request a new CDN entry', async () => {
  const run = photos()
  for (const query of ['?r=1', '?', '?w=960', '?u=https%3A%2F%2Ffirebasestorage.googleapis.com%2Fx', '?_rsc=abc']) {
    const response = await getMeal(run, MEAL, '480', undefined, query)
    if (query === '?') { assert.equal(response.status, 200, 'a bare "?" is the same address'); continue }
    await assertRefused(response, 404, query)
  }
  assert.equal(run.fetched.length, 1, 'no download or resize for an address with a query')
  const subject = await run.load(SUBJECT_ROUTE).GET(request(`/api/photo/x/holder/${PLACE}/192?r=1`), { params: Promise.resolve({ kind: 'holder', id: PLACE, width: '192' }) })
  await assertRefused(subject, 404, 'subject photo with a query')
})

test('walking made-up ids is cut off: lookups nobody has made before are limited whatever the size', async () => {
  const run = photos()
  const made = i => `made-up-${String(i).padStart(4, '0')}`
  let last
  for (let i = 0; i < 120; i++) last = await getMeal(run, made(i), '96')
  await assertRefused(last, 404, 'the 120th made-up id is still just unknown')
  assert.equal(run.reads.length, 120, 'one read each')
  await assertRefused(await getMeal(run, made(120), '96'), 429, 'the 121st is told to slow down')
  assert.equal(run.reads.length, 120, 'and reads nothing')
  // Photos already looked up, and photos a restaurant page lists, are not held up by it.
  assert.equal((await getMeal(run, 'place-meal-1', '96')).status, 200)
  await assertRefused(await getMeal(run, made(0), '96'), 404, 'a known answer')
  assert.equal(run.reads.length, 120)
  assert.equal((await getMeal(run, made(121), '96', '192.0.2.77')).status, 404, 'another visitor is not affected')
})

test('a meal a restaurant page listed stops being served once it leaves the directory and is no longer public', async () => {
  const run = photos()
  assert.equal((await getMeal(run, 'place-meal-1', '480')).status, 200)
  assert.deepEqual(run.reads, [])
  // Its owner makes it private; the next aggregate drops it from the place. Within the ten minutes the server keeps
  // its answers nothing changes; after that the directory no longer lists it and the meal itself is checked.
  run.seed.set('meals/place-meal-1', meal({ userID: 'diner-1', isPublic: false })); run.state.place.meals.shift()
  run.state.clock += 11 * 60 * 1000
  await assertRefused(await getMeal(run, 'place-meal-1', '480'), 404, 'private and no longer listed')
  assert.deepEqual(run.reads, ['meals/place-meal-1'])
  assert.equal((await getMeal(run, 'place-meal-2', '480')).status, 200, 'the meal still listed is still served')
})

test('a small size is made from the app\'s own small copy when the meal has one; 480 and 720 from the original', async () => {
  const small = `${storage.replace('photo.jpg', 'photo-small.jpg')}`
  const run = photos(); run.seed.set(`meals/${MEAL}`, meal({ thumbnailUrl: small }))
  for (const width of ['96', '192', '240']) assert.equal((await getMeal(run, MEAL, width)).status, 200)
  assert.deepEqual(run.fetched, [small, small, small])
  run.fetched.length = 0
  for (const width of ['480', '720', '720.jpg']) assert.equal((await getMeal(run, MEAL, width)).status, 200)
  assert.deepEqual(run.fetched, [storage, storage, storage])
  // A small copy that is not one of Makan's own files is never fetched: the original is used.
  const odd = photos(); odd.seed.set(`meals/${MEAL}`, meal({ thumbnailUrl: 'https://example.com/small.jpg' }))
  assert.equal((await getMeal(odd, MEAL, '96')).status, 200); assert.deepEqual(odd.fetched, [storage])
  // A meal a restaurant page lists: its small copy comes from the cached directory too.
  const listed = photos(); listed.state.place.meals[0].thumb = small
  assert.equal((await getMeal(listed, 'place-meal-1', '240')).status, 200); assert.equal((await getMeal(listed, 'place-meal-1', '720')).status, 200)
  assert.deepEqual(listed.fetched, [small, storage]); assert.deepEqual(listed.reads, [])
})

test('the link-preview copy is a JPEG at 720 only', async () => {
  const run = photos()
  const response = await getMeal(run, MEAL, '720.jpg')
  assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/jpeg')
  const picture = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
  assert.equal(picture.format, 'jpeg'); assert.equal(picture.width, 720)
})

test('a meal a restaurant page lists is found in the cached directory: no database read at all', async () => {
  const run = photos()
  const response = await getMeal(run, 'place-meal-1', '720')
  assert.equal(response.status, 200)
  assert.deepEqual(run.reads, [])
  assert.deepEqual(run.fetched, [storage], 'only the alt and token parameters of a stored address are kept')
})

test('unknown and malformed ids are refused: knowing or guessing an id is never enough', async () => {
  const run = photos()
  await assertRefused(await getMeal(run, 'no-such-meal-01', '480'), 404, 'unknown')
  assert.deepEqual(run.reads, ['meals/no-such-meal-01'])
  run.reads.length = 0
  for (const id of ['short', 'a/b/c/d/e/f', '../../etc/passwd', 'x'.repeat(65), 'has space id', 'meal%2F0001', '']) await assertRefused(await getMeal(run, id, '480'), 404, `malformed: ${id}`)
  assert.deepEqual(run.reads, [], 'a malformed id reads nothing')
  assert.deepEqual(run.fetched, [])
})

test('a meal that is not public today is refused: friends-only, a draft, deleted, moderated, local', async () => {
  for (const extra of [{ isPublic: false }, { isPublic: null }, { isPublic: undefined }, { isPublic: 'true' }, { isDeleted: true }, { deletedAt: 1 }, { isPublicDraft: true }, { isLocalDraft: true }, { isLocalOnly: true }, { storageScope: 'local_private' }, { moderationStatus: 'hidden' }, { moderationStatus: 'removed' }]) {
    const run = photos(); run.seed.set(`meals/${MEAL}`, meal(extra))
    await assertRefused(await getMeal(run, MEAL, '480'), 404, JSON.stringify(extra))
    assert.deepEqual(run.reads, [`meals/${MEAL}`], 'nothing about the author is read for a meal that is not public')
    assert.deepEqual(run.fetched, [], 'and its file is never fetched')
  }
})

test('a meal by an account that may not appear on a public page is refused', async () => {
  const hide = {
    held: run => run.seed.set(`users/${USER}`, user({ accountStatus: 'held' })),
    suspended: run => run.seed.set(`users/${USER}`, user({ accountStatus: 'suspended' })),
    disabled: run => run.seed.set(`users/${USER}`, user({ status: 'disabled' })),
    spam: run => run.seed.set(`users/${USER}`, user({ spamSuspected: true })),
    deleted: run => run.seed.set(`users/${USER}`, user({ isDeleted: true })),
    'no account': run => run.seed.delete(`users/${USER}`),
    'under age': run => run.seed.set(`users/${USER}/private/age`, { underMinimum: true }),
    'birth year under 13': run => run.seed.set(`users/${USER}/private/age`, { birthYear: 2015 }),
    'being deleted': run => run.seed.set(fence(USER), { createdAt: 1 }),
    'an owner id that is a path': run => run.seed.set(`meals/${MEAL}`, meal({ userID: 'users/other' })),
  }
  for (const [why, change] of Object.entries(hide)) {
    const run = photos(); change(run)
    await assertRefused(await getMeal(run, MEAL, '480'), 404, why)
    assert.deepEqual(run.fetched, [], `${why}: the file is never fetched`)
  }
})

test('a photo outside Makan\'s own bucket is refused, never fetched', async () => {
  for (const imageURL of ['https://example.com/a.jpg', '', undefined, storage.replace('https://', 'http://'), storage.replace('munchies-expo.firebasestorage.app', 'another-project.firebasestorage.app'), storage.replace('.com/', '.com.evil.test/')]) {
    const run = photos(); run.seed.set(`meals/${MEAL}`, meal({ imageURL }))
    await assertRefused(await getMeal(run, MEAL, '480'), 404, String(imageURL))
    assert.deepEqual(run.fetched, [])
  }
})

test('only the sizes the site uses are served: nothing above 720, and no other format', async () => {
  const run = photos()
  for (const width of ['960', '1080', '2048', '721', '0', '48', '100', '480.jpg', '720.png', '720.webp', '720.jpg.jpg', 'full', 'original', '-480', '480px', '']) {
    await assertRefused(await getMeal(run, MEAL, width), 404, `width ${width}`)
  }
  assert.deepEqual(run.reads, [], 'a bad size reads nothing')
  assert.deepEqual(run.fetched, [])
  for (const width of ['96', '192', '240', '480', '720']) assert.equal((await getMeal(run, MEAL, width)).status, 200, width)
  const { PHOTO_WIDTHS } = run.load('lib/photo.ts')
  assert.deepEqual([...PHOTO_WIDTHS], [96, 192, 240, 480, 720])
})

test('a failure is an error, never the original: lookup, download, a non-image, an oversized file, a busy visitor', async () => {
  // The lookup could not be made: "try later", not "gone" (a 404 would be kept by the CDN).
  const lookup = photos(); lookup.failures.add(`meals/${MEAL}`)
  const failed = await getMeal(lookup, MEAL, '480')
  await assertRefused(failed, 503, 'lookup failed'); assert.equal(failed.headers.get('cache-control'), 'no-store')
  const author = photos(); author.failures.add(`users/${USER}`)
  await assertRefused(await getMeal(author, MEAL, '480'), 503, 'author check failed')
  const upstream = {
    'Storage is down': async () => { throw new Error('offline') },
    'Storage says 404': async () => new Response('gone', { status: 404 }),
    'Storage says 403': async () => new Response('denied', { status: 403 }),
    'Storage redirects': async () => new Response(null, { status: 302, headers: { location: 'https://example.com/elsewhere.jpg' } }),
    'not an image': async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    'a video': async () => new Response(ORIGINAL, { headers: { 'content-type': 'video/mp4' } }),
    'declared too large': async () => new Response(ORIGINAL, { headers: { 'content-type': 'image/jpeg', 'content-length': String(16 * 1024 * 1024) } }),
    'bytes that are not a picture': async () => new Response('not a picture at all', { headers: { 'content-type': 'image/jpeg' } }),
  }
  for (const [why, answer] of Object.entries(upstream)) {
    const run = photos(); run.state.fetch = answer
    const response = await getMeal(run, MEAL, '480')
    await assertRefused(response, 503, why); assert.equal(response.headers.get('cache-control'), 'no-store', why)
  }
  // One address asking for more photos than a page holds is told to slow down. Other visitors are not affected.
  const busy = photos()
  let last
  for (let i = 0; i < 121; i++) last = await getMeal(busy, MEAL, '480')
  await assertRefused(last, 429, 'rate limited'); assert.equal(last.headers.get('retry-after'), '60'); assert.equal(last.headers.get('cache-control'), 'no-store')
  await assertRefused(await getMeal(busy, MEAL, '720'), 429, 'the two large sizes share the limit')
  assert.equal((await getMeal(busy, MEAL, '480', '192.0.2.99')).status, 200)
  // The small sizes have their own limit: the home page's globe loads one 96 px photo per venue, hundreds in all.
  for (let i = 0; i < 400; i++) last = await getMeal(busy, MEAL, '96')
  assert.equal(last.status, 200, 'a page of small photos is not rate limited')
})

test('a photo found by its subject: a Maître d\' holder and venue by place id, and nothing for an unknown kind', async () => {
  const run = photos()
  run.state.directory.venues[0].photo = `${storage}?venue-meal`
  const holder = await getSubject(run, 'holder', PLACE, '192')
  assertNoWayOut(holder, 'holder'); assert.equal(holder.status, 200); assert.equal(holder.headers.get('content-type'), 'image/webp')
  assert.equal((await getSubject(run, 'crown', PLACE, '720')).status, 200)
  assert.deepEqual(run.reads, [], 'both come from the Maître d\' list the pages already hold')
  assert.deepEqual(run.fetched, [storage, storage])
  await assertRefused(await getSubject(run, 'holder', 'ChIJunknownplace1', '192'), 404, 'a place with no holder')
  await assertRefused(await getSubject(run, 'holder', PLACE, '960'), 404, 'a size the site does not use')
  for (const kind of ['user', 'uid', 'meal', 'url', 'original', '']) await assertRefused(await getSubject(run, kind, PLACE, '192'), 404, `kind ${kind}`)
  run.state.failCrowns = true
  await assertRefused(await getSubject(run, 'holder', PLACE, '192'), 503, 'the list could not be read')
})

test('a profile photo and a meal author photo are served only while the Share v2 pages that show them are on', async () => {
  const on = photos(); on.useCache()
  assert.equal((await getSubject(on, 'profile', KEY, '192')).status, 200)
  assert.equal((await getSubject(on, 'author', MEAL, '96')).status, 200)
  // The profile and the meal are loaded once; the answer is kept ten minutes, so another size reads nothing.
  on.reads.length = 0
  assert.equal((await getSubject(on, 'author', MEAL, '192')).status, 200); assert.equal((await getSubject(on, 'profile', KEY, '96')).status, 200)
  assert.deepEqual(on.reads, [])
  // A profile that is gone, and an account with no public profile, have no photo here either.
  const gone = photos(); gone.useCache(); gone.seed.set(`users/${USER}`, user({ accountStatus: 'held' }))
  await assertRefused(await getSubject(gone, 'profile', KEY, '192'), 404, 'held profile')
  await assertRefused(await getSubject(gone, 'author', MEAL, '96'), 404, 'held author')
  for (const env of [{}, { SHARE_V2_PAGES: '0' }, { SHARE_V2_PAGES: 'true' }]) {
    const off = photos({ env }); off.useCache()
    await assertRefused(await getSubject(off, 'profile', KEY, '192'), 404, 'profile, switch off')
    await assertRefused(await getSubject(off, 'author', MEAL, '96'), 404, 'author, switch off')
    assert.deepEqual(off.reads, [], 'nothing is read with the switch off')
  }
  // PROFILE_PAGES alone ("Add me", 22 Dec 2026): the profile's photo, not a shared meal's author.
  const profileOnly = photos({ env: { PROFILE_PAGES: '1', SHARE_STORAGE_BUCKETS: BUCKET } }); profileOnly.useCache()
  assert.equal((await getSubject(profileOnly, 'profile', KEY, '192')).status, 200)
  await assertRefused(await getSubject(profileOnly, 'author', MEAL, '96'), 404, 'author, profile pages only')
})

test('the fixture lane serves its bundled photos through the same route, with no database and no fetch', async () => {
  const run = lane({ fixtures: true })
  const response = await getMeal(run, 'fixture-public-meal', '480')
  assertNoWayOut(response, 'fixture'); assert.equal(response.status, 200)
  assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).width, 480)
  await assertRefused(await getMeal(run, 'fixture-private-meal', '480'), 404, 'the private fixture')
  await assertRefused(await getMeal(run, 'fixture-unknown-meal', '480'), 404, 'an unknown fixture')
})

test('the old thumbnail route is retired: 410, whatever it is asked, and it goes nowhere', async () => {
  const run = lane()
  for (const query of ['', `?w=480&u=${encodeURIComponent(storage)}`, `?u=${encodeURIComponent(`${storage}?alt=media&token=t`)}&w=960`]) {
    const response = await run.load('app/api/thumb/route.ts').GET(request(`/api/thumb${query}`))
    assert.equal(response.status, 410); assert.equal(response.headers.get('location'), null); assert.equal(response.headers.get('x-robots-tag'), 'noindex')
  }
  assert.deepEqual(run.reads, [])
})

test('a meal with no owner id is still served, as the meal page and the restaurant page list it', async () => {
  const run = photos(); run.seed.set(`meals/${MEAL}`, meal({ userID: undefined }))
  assert.equal((await getMeal(run, MEAL, '480')).status, 200)
  assert.deepEqual(run.reads, [`meals/${MEAL}`])
})

// ---- 3 Dec 2026: share cards and invite hosts' photos, the last Storage addresses the pages carried ----

const STORY = `${storage.replace('photo.jpg', 'story.jpg')}?alt=media&token=story-token`
/** A lane whose Storage answers with a picture of the given size. */
function drawn(width, height, options) {
  const run = photos(options)
  const picture = sharp({ create: { width, height, channels: 3, background: '#ff9932' } }).jpeg().toBuffer()
  run.state.fetch = async (url) => { run.fetched.push(String(url)); const bytes = await picture; return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'content-length': String(bytes.length) } }) }
  return run
}
const sizeOf = async (response) => { const picture = await sharp(Buffer.from(await response.arrayBuffer())).metadata(); return [picture.format, picture.width, picture.height] }

test('a meal\'s story card is served by meal id at its own size, under the meal photo\'s gate, with the Share v2 switch on or off', async () => {
  for (const env of [undefined, { env: {} }]) {
    const run = drawn(1080, 1920, env); run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY }))
    const response = await getCard(run, 'meal', MEAL, 'story.jpg')
    assertNoWayOut(response, 'story card'); assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'image/jpeg')
    assert.equal(response.headers.get('cache-control'), 'public, max-age=2419200, stale-while-revalidate=86400')
    assert.doesNotMatch(JSON.stringify([...response.headers]), /firebasestorage|story\.jpg\?|token/)
    assert.deepEqual(await sizeOf(response), ['jpeg', 1080, 1920], 'not shrunk to 720, not enlarged')
    assert.deepEqual(run.fetched, [STORY], 'the server fetched the card; the browser was told nothing about it')
    // The meal through a field mask, then its author's standing: 1 + 3 reads. A second request reads nothing.
    assert.deepEqual(run.reads, [`meals/${MEAL}`, `users/${USER}`, `users/${USER}/private/age`, fence(USER)])
    assert.deepEqual(run.masks[0].mask.sort(), ['deletedAt', 'imageURL', 'isDeleted', 'isLocalDraft', 'isLocalOnly', 'isPublic', 'isPublicDraft', 'moderationStatus', 'shareCardUrl', 'storageScope', 'uid', 'userID'])
    run.reads.length = 0
    assert.equal((await getCard(run, 'meal', MEAL, 'story.jpg')).status, 200); assert.deepEqual(run.reads, [])
  }
  const refused = {
    'no story card': run => run.seed.set(`meals/${MEAL}`, meal()),
    'a private meal': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY, isPublic: false })),
    'a moderated meal': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY, moderationStatus: 'hidden' })),
    'a deleted meal': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY, isDeleted: true })),
    'a held author': run => { run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY })); run.seed.set(`users/${USER}`, user({ accountStatus: 'held' })) },
    'an author being deleted': run => { run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY })); run.seed.set(fence(USER), { createdAt: 1 }) },
    'a card outside Makan\'s bucket': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY.replace(BUCKET, 'another-project.firebasestorage.app') })),
    'a card on another host': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: 'https://example.com/story.jpg' })),
    'a card over http': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY.replace('https://', 'http://') })),
    // the meal's own photo named as its card must not leave above the photo's 720 limit
    'a card that is the meal\'s own photo': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: `${storage}?alt=media&token=t` })),
    'the same file under another token': run => run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: `${storage}?alt=media&token=another` })),
  }
  for (const [why, change] of Object.entries(refused)) {
    const run = drawn(1080, 1920); change(run)
    await assertRefused(await getCard(run, 'meal', MEAL, 'story.jpg'), 404, why)
    assert.deepEqual(run.fetched, [], `${why}: nothing is fetched`)
  }
  // A card that could not be looked up is "try later", never "gone" and never the file.
  const failed = drawn(1080, 1920); failed.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY })); failed.failures.add(`meals/${MEAL}`)
  await assertRefused(await getCard(failed, 'meal', MEAL, 'story.jpg'), 503, 'lookup failed')
})

test('a stored card is served only while the Share v2 pages that name it are on, one JPEG per language, never wider than 1200', async () => {
  const subjects = { meal: MEAL, place: PLACE }
  for (const [kind, id] of Object.entries(subjects)) {
    for (const locale of ['en', 'id']) {
      const run = drawn(2400, 1260); run.useCache(); run.seed.set(`shareCardMeta/${kind}_${id}`, cardRecord(kind, id))
      const response = await getCard(run, kind, id, `${locale}.jpg`)
      assertNoWayOut(response, `${kind} ${locale}`); assert.equal(response.status, 200, `${kind} ${locale}`)
      assert.deepEqual(await sizeOf(response), ['jpeg', 1200, 630], 'a larger file is brought down to 1200')
      assert.deepEqual(run.fetched, [card(kind, id, BUCKET, locale)], 'this language\'s file, and only it')
      // The answer is kept ten minutes: asking again reads nothing.
      run.reads.length = 0
      assert.equal((await getCard(run, kind, id, `${locale}.jpg`)).status, 200); assert.deepEqual(run.reads, [], `${kind} ${locale}`)
    }
    // No record: nothing to serve. Switch off: nothing is read at all.
    const none = drawn(1200, 630); none.useCache()
    await assertRefused(await getCard(none, kind, id, 'en.jpg'), 404, `${kind}: no record`)
    for (const env of [{}, { SHARE_V2_PAGES: '0' }, { SHARE_V2_PAGES: 'true' }]) {
      const off = drawn(1200, 630, { env: { ...env, SHARE_STORAGE_BUCKETS: BUCKET } }); off.useCache(); off.seed.set(`shareCardMeta/${kind}_${id}`, cardRecord(kind, id))
      await assertRefused(await getCard(off, kind, id, 'en.jpg'), 404, `${kind}: switch off`)
      assert.deepEqual(off.reads, [], 'nothing is read with the switch off'); assert.deepEqual(off.fetched, [])
    }
  }
  // A subject that is gone has no card, whatever its record says.
  const held = drawn(1200, 630); held.useCache(); held.seed.set(`users/${USER}`, user({ accountStatus: 'held' }))
  held.seed.set(`shareCardMeta/meal_${MEAL}`, cardRecord('meal', MEAL)); held.seed.set(`shareCardMeta/profile_${KEY}`, cardRecord('profile', KEY))
  await assertRefused(await getCard(held, 'meal', MEAL, 'en.jpg'), 404, 'a meal by a held account')
  await assertRefused(await getCard(held, 'profile', KEY, 'en.jpg'), 404, 'a profile has no stored card')
  const unlisted = drawn(1200, 630); unlisted.useCache(); unlisted.state.place = null; unlisted.seed.set(`shareCardMeta/place_${PLACE}`, cardRecord('place', PLACE))
  await assertRefused(await getCard(unlisted, 'place', PLACE, 'en.jpg'), 404, 'a place the directory does not list')
  assert.deepEqual(unlisted.fetched, [])
})

test('a card address is exact: only en.jpg, id.jpg and a meal\'s story.jpg, a known kind, a well-formed id, and no query', async () => {
  const run = drawn(1200, 630); run.useCache()
  for (const [kind, id] of [['meal', MEAL], ['place', PLACE], ['profile', KEY]]) run.seed.set(`shareCardMeta/${kind}_${id}`, cardRecord(kind, id))
  run.seed.set(`meals/${MEAL}`, meal({ shareCardUrl: STORY }))
  for (const file of ['en', 'id', 'story', 'en.png', 'en.webp', 'EN.jpg', 'de.jpg', 'en.jpg.jpg', '1200.jpg', '720.jpg', 'original.jpg', 'card.jpg', '']) await assertRefused(await getCard(run, 'meal', MEAL, file), 404, `file ${file}`)
  await assertRefused(await getCard(run, 'place', PLACE, 'story.jpg'), 404, 'a place has no story card')
  await assertRefused(await getCard(run, 'profile', KEY, 'story.jpg'), 404, 'a profile has no story card')
  for (const kind of ['user', 'uid', 'author', 'holder', 'x', 'card', '']) await assertRefused(await getCard(run, kind, MEAL, 'en.jpg'), 404, `kind ${kind}`)
  for (const id of ['short', 'a/b', '../x', 'has space id', 'x'.repeat(65)]) { await assertRefused(await getCard(run, 'meal', id, 'en.jpg'), 404, `id ${id}`); await assertRefused(await getCard(run, 'meal', id, 'story.jpg'), 404, `story id ${id}`) }
  // A profile card is found by the public key only: a uid is not a key.
  await assertRefused(await getCard(run, 'profile', USER, 'en.jpg'), 404, 'a uid in place of the public key')
  assert.deepEqual(run.reads, [], 'none of these reads anything'); assert.deepEqual(run.fetched, [])
  const query = await run.load('app/api/photo/card/[kind]/[id]/[file]/route.ts').GET(request(`/api/photo/card/meal/${MEAL}/en.jpg?v=2`), { params: Promise.resolve({ kind: 'meal', id: MEAL, file: 'en.jpg' }) })
  await assertRefused(query, 404, 'a card address with a query')
  assert.deepEqual(run.fetched, [])
})

test('a card the backend drops stops being served within ten minutes, and walking made-up card ids is cut off', async () => {
  const run = drawn(1200, 630); run.useCache(); run.seed.set(`shareCardMeta/place_${PLACE}`, cardRecord('place', PLACE))
  assert.equal((await getCard(run, 'place', PLACE, 'en.jpg')).status, 200)
  run.seed.set(`shareCardMeta/place_${PLACE}`, cardRecord('place', PLACE, { drop: true }))
  run.state.clock += 11 * 60 * 1000
  await assertRefused(await getCard(run, 'place', PLACE, 'en.jpg'), 404, 'dropped')
  const walk = drawn(1200, 630)
  const made = i => `made-up-${String(i).padStart(4, '0')}`
  let last
  for (let i = 0; i < 120; i++) last = await getCard(walk, 'meal', made(i), 'story.jpg')
  await assertRefused(last, 404, 'the 120th made-up id is still just unknown')
  await assertRefused(await getCard(walk, 'meal', made(120), 'story.jpg'), 429, 'the 121st is told to slow down')
  assert.equal(walk.reads.length, 120, 'and reads nothing')
})

const INVITE = 'AbCdEfGhIjKl'
const tableInvite = (run, extra = {}) => ({ consentVersion: 2, status: 'active', tokenHash: 'f'.repeat(64), hostDisplayName: 'Dewi', hostAvatarUrl: `${storage}?host`, expiresAt: { toMillis: () => run.state.clock + 60_000 }, ...extra })
const tasteInvite = (run, extra = {}) => ({ hostUid: USER, secret: 's'.repeat(43), status: 'active', expiresAt: { toMillis: () => run.state.clock + 60_000 }, ...extra })

test('a table invite host\'s photo is served by the invite\'s public id, small sizes only, while the invite is live; the address carries no secret', async () => {
  const run = photos(); run.seed.set(`tableInvites/${INVITE}`, tableInvite(run))
  const response = await getSubject(run, 'table-host', INVITE, '240')
  assertNoWayOut(response, 'table host'); assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/webp')
  assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).width, 240)
  assert.deepEqual(run.reads, [`tableInvites/${INVITE}`], 'one read')
  assert.deepEqual(run.fetched, [storage], 'only the alt and token parameters of the stored address are kept')
  for (const width of ['96', '192']) assert.equal((await getSubject(run, 'table-host', INVITE, width)).status, 200)
  assert.deepEqual(run.reads, [`tableInvites/${INVITE}`], 'the answer is kept ten minutes')
  for (const width of ['480', '720', '720.jpg']) await assertRefused(await getSubject(run, 'table-host', INVITE, width), 404, `width ${width}`)
  const live = {
    revoked: { status: 'revoked' }, full: { status: 'full' }, 'another status': { status: 'other' }, 'an old consent version': { consentVersion: 1 },
    expired: { expiresAt: { toMillis: () => 0 } }, 'no expiry': { expiresAt: undefined },
    'no photo': { hostAvatarUrl: '' }, 'a photo on another host': { hostAvatarUrl: 'https://example.com/avatar.jpg' },
    'a photo in another bucket': { hostAvatarUrl: storage.replace(BUCKET, 'another-project.firebasestorage.app') },
  }
  for (const [why, change] of Object.entries(live)) {
    const gone = photos(); gone.seed.set(`tableInvites/${INVITE}`, tableInvite(gone, change))
    await assertRefused(await getSubject(gone, 'table-host', INVITE, '240'), 404, why)
    assert.deepEqual(gone.fetched, [], `${why}: nothing is fetched`)
  }
  const unknown = photos()
  await assertRefused(await getSubject(unknown, 'table-host', 'ZzZzZzZzZzZz', '240'), 404, 'an unknown invite')
  for (const id of ['short', 'x'.repeat(13), 'has space 12', `${INVITE}.${'s'.repeat(43)}`]) await assertRefused(await getSubject(unknown, 'table-host', id, '240'), 404, `id ${id}`)
  assert.deepEqual(unknown.reads, ['tableInvites/ZzZzZzZzZzZz'], 'a malformed id, or an id with a secret attached, reads nothing')
  const failed = photos(); failed.seed.set(`tableInvites/${INVITE}`, tableInvite(failed)); failed.failures.add(`tableInvites/${INVITE}`)
  await assertRefused(await getSubject(failed, 'table-host', INVITE, '240'), 503, 'lookup failed')
})

test('a taste-match host\'s photo is served by the link\'s public id while the link is live and the host may be shown', async () => {
  const seedTaste = (run, invite = {}) => { run.seed.set('config/tasteMatchInvite', { enabled: true }); run.seed.set(`tasteInvites/${INVITE}`, tasteInvite(run, invite)) }
  const run = photos(); seedTaste(run)
  const response = await getSubject(run, 'taste-host', INVITE, '192')
  assertNoWayOut(response, 'taste host'); assert.equal(response.status, 200)
  assert.deepEqual(run.reads, ['config/tasteMatchInvite', `tasteInvites/${INVITE}`, `users/${USER}`], 'three reads, as the landing page makes before its meals')
  assert.deepEqual(run.fetched, [storage])
  run.reads.length = 0
  assert.equal((await getSubject(run, 'taste-host', INVITE, '96')).status, 200); assert.deepEqual(run.reads, [])
  await assertRefused(await getSubject(run, 'taste-host', INVITE, '480'), 404, 'a large size')
  const gone = {
    'the feature off': r => r.seed.set('config/tasteMatchInvite', {}),
    revoked: r => seedTaste(r, { status: 'revoked' }),
    expired: r => seedTaste(r, { expiresAt: { toMillis: () => 0 } }),
    'not active': r => seedTaste(r, { status: 'pending' }),
    'a suspended host': r => r.seed.set(`users/${USER}`, user({ accountStatus: 'suspended' })),
    'a hidden host': r => r.seed.set(`users/${USER}`, user({ moderationStatus: 'hidden' })),
    'a deleted host': r => r.seed.set(`users/${USER}`, user({ isDeleted: true })),
    'no host account': r => r.seed.delete(`users/${USER}`),
    'a photo outside Makan\'s bucket': r => r.seed.set(`users/${USER}`, user({ photoURL: 'https://example.com/h.jpg' })),
  }
  for (const [why, change] of Object.entries(gone)) {
    const other = photos(); seedTaste(other); change(other)
    await assertRefused(await getSubject(other, 'taste-host', INVITE, '192'), 404, why)
    assert.deepEqual(other.fetched, [], `${why}: nothing is fetched`)
  }
})

test('the fixture lane serves its story card and its invite hosts\' photos through the same routes, with no database and no fetch', async () => {
  const run = lane({ fixtures: true })
  const story = await getCard(run, 'meal', 'fixture-card-meal', 'story.jpg')
  assertNoWayOut(story, 'fixture story card'); assert.equal(story.status, 200); assert.equal(story.headers.get('content-type'), 'image/jpeg')
  await assertRefused(await getCard(run, 'meal', 'fixture-public-meal', 'story.jpg'), 404, 'a fixture meal with no card')
  await assertRefused(await getCard(run, 'meal', 'fixture-private-meal', 'story.jpg'), 404, 'the private fixture')
  await assertRefused(await getCard(run, 'meal', 'fixture-card-meal', 'en.jpg'), 404, 'the lane has no stored cards')
  for (const kind of ['table-host', 'taste-host']) {
    assert.equal((await getSubject(run, kind, 'hostPhoto001', '192')).status, 200, kind)
    await assertRefused(await getSubject(run, kind, kind === 'table-host' ? 'fixtureTable' : 'fixtureTaste', '192'), 404, `${kind}: a host with no photo`)
    await assertRefused(await getSubject(run, kind, kind === 'table-host' ? 'revokedTable' : 'revokedTaste', '192'), 404, `${kind}: revoked`)
  }
})
