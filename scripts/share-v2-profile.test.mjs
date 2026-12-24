import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { lane, KEY, USER, PLACE, MEAL, PROFILE_ROUTE, PLACE_ROUTE, MEAL_ROUTE, BUCKET, user, meal, cardRecord, fence, storage } from './share-v2-test-lane.mjs'

// RM20616 A12 U3 — the public profile page, /u/<handle>-<key>. RM20603's tests, resumed and extended.
// "Add me" (Devon, 22 Dec 2026, option 5F) redrew the page: the person, up to six of their meals, one button.
const sharp = createRequire(import.meta.url)('sharp')
const DATA = 'lib/public-profile-data.ts'
const ADD_ME_ROUTE = 'app/api/photo/add-me/[key]/[file]/route.ts'
const SLUG = `dewi-l-${KEY}`
const open = (run, locale = 'en', slug = SLUG) => run.page(PROFILE_ROUTE, { locale, slug })
const PERSONAL = /Dewi|dewi|photo\.jpg|Captioned|Warung|BIO TEXT|PRIVATE/
const profilePaths = path => [`publicProfileKeys/${KEY}`, `users/${USER}`, `users/${USER}/private/age`, `users/${USER}/publicTasteGraph/top3`, fence(USER)].includes(path) || path.startsWith('meals/')

function assertGone(out, why) {
  assert.equal(out.thrown, null, why)
  assert.match(out.html, /Unavailable/, why)
  assert.match(out.html, /Get Makan the app/, why)
  assert.doesNotMatch(out.text, PERSONAL, why)
  assert.deepEqual(out.metadata, { robots: { index: false, follow: true } }, why)
}

test('the page shows the owner by name, with their public meals, and nothing else about them', async () => {
  const run = lane(); run.seed.set('meals/m2', meal({ isPublic: false, caption: 'FRIENDS ONLY' }))
  const profile = await run.load(DATA).loadPublicProfileData(run.db, KEY, 2026)
  assert.deepEqual(profile.top3.map(entry => entry.rank), [1, 3])
  assert.equal(profile.recent.length, 9)
  assert.equal(profile.slug, SLUG)
  assert.deepEqual(Object.keys(profile).sort(), ['avatar', 'handle', 'key', 'name', 'recent', 'slug', 'top3'])
  assert.doesNotMatch(JSON.stringify(profile), /FRIENDS ONLY|PRIVATE EMAIL|PRIVATE PHONE|BIO TEXT|profile-host/)
  assert.equal(run.reads.length, 17)
  assert.ok(run.reads.every(profilePaths), run.reads.filter(path => !profilePaths(path)).join())
  const out = await open(lane())
  assert.match(out.html, /<h1>Dewi Lestari<\/h1>/)
  assert.doesNotMatch(out.text, /BIO TEXT|PRIVATE EMAIL|PRIVATE PHONE|profile-host|followers|following|2026-/)
  // A photo is described by where the meal was saved, never by the diner's caption.
  assert.doesNotMatch(out.text, /Captioned by the diner/)
  assert.doesNotMatch(JSON.stringify(profile), /Captioned by the diner|caption/)
  assert.match(out.html, /<img src="[^"]+" alt="A meal saved at Warung Bu Sri on Makan"/)
  const unplaced = lane(); for (const id of ['m1', 'm2', 'm3']) unplaced.seed.set(`meals/${id}`, meal({ locationName: undefined, timestamp: -1 }))
  assert.match((await open(unplaced)).html, /<li><img src="\/api\/photo\/m1\/480" alt="A meal"/)
})

test('"Discoverable in Search" off means search only: the owner\'s page still opens when they send the link', async () => {
  const run = lane(); run.seed.set(`users/${USER}`, user({ discoverable_by_friends_of_friends: false }))
  const out = await open(run)
  assert.match(out.html, /<h1>Dewi Lestari<\/h1>/)
  assert.equal(out.metadata.title, 'Add me on Makan')
})

test('an account that is deleted, held, disabled, spam or unfinished gets the gone page: no name, no photo, 4 reads', async () => {
  const hidden = [{ isDeleted: true }, { deletedAt: 1 }, { isSpam: true }, { spamSuspected: true }, { accountStatus: 'closing' }, { username: 'user_abcdefgh_abc123' }, { username: '' },
    { name: '', display_name: '', profileSetupCompletedAt: undefined }, { name: {}, display_name: ' ', profileSetupCompletedAt: undefined }]
  for (const field of ['accountStatus', 'status', 'visibility_status', 'moderationStatus']) {
    for (const status of ['deleted', 'disabled', 'held', 'hidden', 'moderated', 'pending', 'suspended', 'spam', 'banned', 'deactivated']) hidden.push({ [field]: status })
  }
  for (const extra of hidden) {
    const run = lane(); run.seed.set(`users/${USER}`, user(extra))
    assertGone(await open(run), JSON.stringify(extra))
    assert.equal(run.reads.length, 4, JSON.stringify(extra))
  }
})

test('an account under the minimum age gets the gone page', async () => {
  for (const age of [{ underMinimum: true }, { birthYear: 2014 }, { birthYear: 2026 }]) {
    const run = lane(); run.seed.set(`users/${USER}/private/age`, age)
    assertGone(await open(run), JSON.stringify(age))
    assert.equal(run.reads.length, 4)
  }
  const old = lane(); old.seed.delete(`users/${USER}/private/age`)
  assert.match((await open(old)).html, /<h1>Dewi Lestari<\/h1>/, 'an account from before the age question stays open')
})

test('RM20616 R1: a young account (born 2008 or later in 2026) gets the gone page, with no extra read', async () => {
  for (const birthYear of [2008, 2010]) {
    const run = lane(); run.seed.set(`users/${USER}/private/age`, { birthYear })
    assertGone(await open(run), String(birthYear))
    assert.equal(run.reads.length, 4)
  }
  // Asked again in Indonesia (Devon, 24 Dec 2026): the later answer is loaded with the first one, and counts.
  const again = lane(); again.seed.set(`users/${USER}/private/age`, { birthYear: 1994, againYear: 1994, againYoungestYear: 2010 })
  assertGone(await open(again), 'a later answer of 2010')
  const adult = lane(); adult.seed.set(`users/${USER}/private/age`, { birthYear: 2007 })
  assert.match((await open(adult)).html, /<h1>Dewi Lestari<\/h1>/, 'born 2007 is 19 in 2026')
})

test('an unknown key, a key with no account, and a link that is not a profile link get the gone page', async () => {
  const unknown = lane(); unknown.seed.delete(`publicProfileKeys/${KEY}`)
  assertGone(await open(unknown), 'unknown key'); assert.equal(unknown.reads.length, 1)
  const orphan = lane(); orphan.seed.delete(`users/${USER}`)
  assertGone(await open(orphan), 'no account'); assert.equal(orphan.reads.length, 4)
  for (const slug of ['short', 'dewi-1234567!', 'a'.repeat(81), '../x-k3f9q2x7', KEY, `-${KEY}`, `Dewi-${KEY}`]) {
    const run = lane()
    assertGone(await open(run, 'en', slug), slug); assert.equal(run.reads.length, 0, slug)
  }
})

test('a read that fails gets the gone page, and the log line names nobody', async () => {
  for (const path of [`publicProfileKeys/${KEY}`, `users/${USER}`, `users/${USER}/private/age`, fence(USER), `users/${USER}/publicTasteGraph/top3`, 'meals/m1']) {
    const run = lane(); run.failures.add(path)
    assertGone(await open(run), path)
    assert.deepEqual(run.logs, ['Public profile unavailable.'])
  }
})

test('a friends-only, draft, local, deleted, moderated or someone else\'s meal never appears, in TOP 3 or Recent', async () => {
  for (const extra of [{ isPublic: false }, { isPublic: null }, { isPublic: undefined }, { isPublicDraft: true }, { isLocalDraft: true }, { isLocalOnly: true }, { storageScope: 'local_private' }, { isDeleted: true }, { deletedAt: 1 }, { moderationStatus: 'held' }, { userID: 'another-person' }]) {
    const run = lane()
    const hidden = { ...extra, caption: 'PRIVATE SENTINEL', imageURL: `${storage}?private-sentinel` }
    run.seed.set('meals/m1', meal({ ...hidden, timestamp: -1 }))
    // Recent's query asks for public, active meals of this owner; the page must not rely on the query alone.
    run.seed.set('meals/recent3', { ...meal({ timestamp: 103 }), ...hidden, ...(extra.userID ? {} : { userID: USER }) })
    const out = await open(run)
    assert.match(out.html, /<h1>Dewi Lestari<\/h1>/)
    assert.doesNotMatch(out.text, /PRIVATE SENTINEL|private-sentinel|photo\/m1\/|photo\/recent3\//, JSON.stringify(extra))
  }
  const query = lane()
  query.db.collection = () => ({ where() { return this }, orderBy() { return this }, limit() { return this }, select() { return this },
    get: async () => ({ docs: [{ id: 'leaked', data: () => meal({ isPublic: false, caption: 'PRIVATE SENTINEL' }) }, { id: 'other', data: () => meal({ userID: 'another-person', caption: 'PRIVATE SENTINEL' }) }] }) })
  assert.doesNotMatch((await open(query)).text, /PRIVATE SENTINEL|photo\/leaked|photo\/other/)
})

test('the page shows a person and their meals only: no place, no title, no link to a meal, and nothing it does not use is read', async () => {
  const run = lane()
  const out = await open(run)
  assert.doesNotMatch(out.html, /Maître|warung-bu-sri|href="\/(meal|places)\//)
  assert.ok(!run.reads.some(path => /maitred|shareCardMeta/.test(path)), run.reads.join())
})

test('any number of meals fills the page: none, one, two, three, four, five and more than six', async () => {
  const withMeals = (count) => {
    const run = lane(); run.useCache(); run.seed.set(`users/${USER}/publicTasteGraph/top3`, { entries: [{ mealId: 'one1' }] })
    for (const key of [...run.seed.keys()]) if (key.startsWith('meals/')) run.seed.delete(key)
    for (let i = 1; i <= count; i++) run.seed.set(`meals/one${i}`, meal({ timestamp: 100 - i }))
    return run
  }
  for (const [saved, shown] of [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 4], [6, 6], [9, 6]]) {
    const out = await open(withMeals(saved))
    assert.equal((out.html.match(/<li>/g) ?? []).length, shown, `${saved} meals`)
    assert.equal(out.html.includes(`data-meals="${shown}"`), shown > 0, `${saved} meals`)
    // The top meal is also among the newest, and shows once.
    assert.equal((out.html.match(/<img src="\/api\/photo\/one1\//g) ?? []).length, Math.min(shown, 1), `${saved} meals`)
    assert.match(out.html, /<h1>Dewi Lestari<\/h1>/); assert.match(out.html, />Follow Dewi Lestari</)
    const image = out.metadata.openGraph.images[0].url
    if (shown) assert.match(image, new RegExp(`^https://www\\.makanofficial\\.com/api/photo/add-me/${KEY}/[0-9a-f]{10}\\.jpg$`), `${saved} meals`)
    else assert.equal(image, 'https://www.makanofficial.com/opengraph-image')
  }
})

test('profile cache: 17 reads cold, none warm, concurrent requests share one load, and a closed account drops out after 5 minutes', async () => {
  const run = lane(); run.useCache(); const api = run.load('lib/public-profile.ts')
  await Promise.all([api.getPublicProfile(KEY), api.getPublicProfile(KEY), api.getPublicProfile(KEY)])
  assert.equal(run.reads.length, 17)
  run.nextRequest(); run.reads.length = 0
  assert.ok(await api.getPublicProfile(KEY)); assert.equal(run.reads.length, 0)
  run.seed.set(`users/${USER}`, user({ accountStatus: 'held' }))
  run.state.clock += 300_001; run.nextRequest()
  assert.equal(await api.getPublicProfile(KEY), null)
  assert.equal(run.reads.length, 4)
})

test('the page carries the board\'s words only, in English and Bahasa, and a stale handle redirects', async () => {
  const en = await open(lane())
  assert.match(en.html, />Follow Dewi Lestari</)
  // The Bahasa lines stay in English until a fluent reader has checked them (Devon, 22 Dec 2026).
  const id = await open(lane(), 'id')
  for (const out of [en, id]) {
    assert.equal(out.metadata.title, 'Add me on Makan')
    for (const part of [out.metadata, out.metadata.openGraph, out.metadata.twitter]) assert.equal(part.description, undefined)
    assert.doesNotMatch(out.text, /@dewi|TOP 3|Recent|Maître/)
  }
  assert.equal(id.metadata.alternates.canonical, `https://www.makanofficial.com/id/u/${SLUG}`)
  assert.deepEqual(id.metadata.robots, { index: false, follow: true })
  assert.match(id.html, /href="\/id\/app"/)
  assert.equal((await open(lane(), 'id', `old-name-${KEY}`)).thrown, `REDIRECT_308:/id/u/${SLUG}`)
  assert.equal((await open(lane(), 'en', `old-name-${KEY}`)).thrown, `REDIRECT_308:/u/${SLUG}`)
})

test('the message picture is the person\'s own public meals, by an address that names only the public key', async () => {
  const run = lane(); run.seed.set(`shareCardMeta/profile_${KEY}`, cardRecord('profile', KEY))
  const out = await open(run)
  const { url } = out.metadata.openGraph.images[0]
  assert.match(url, new RegExp(`/api/photo/add-me/${KEY}/[0-9a-f]{10}\\.jpg$`))
  assert.deepEqual(out.metadata.twitter.images, [url])
  assert.equal(out.metadata.openGraph.type, 'profile')
  assert.doesNotMatch(out.text, new RegExp(`firebasestorage|token=|alt=media|${USER}`))
  // Another set of meals is another address, so a chat app never keeps showing a meal that has gone.
  const changed = lane(); changed.seed.set('meals/m1', meal({ isPublic: false }))
  assert.notEqual((await open(changed)).metadata.openGraph.images[0].url, url)
})

test('the message picture is one JPEG of up to three meals, served for the current set only and never for a closed or young account', async () => {
  const PICTURE = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#ff9932' } }).jpeg().toBuffer()
  const make = (options) => {
    const run = lane(options); run.useCache(); run.fetched = []
    run.state.fetch = async (url) => { run.fetched.push(String(url)); return new Response(PICTURE, { headers: { 'content-type': 'image/jpeg', 'content-length': String(PICTURE.length) } }) }
    return run
  }
  const get = (run, key, file, query = '') => { run.nextRequest(); return run.load(ADD_ME_ROUTE).GET(new Request(`https://www.makanofficial.com/api/photo/add-me/${key}/${file}${query}`, { headers: { 'x-forwarded-for': '192.0.2.10' } }), { params: Promise.resolve({ key, file }) }) }
  const fileOf = async (run) => (await open(run)).metadata.openGraph.images[0].url.split('/').at(-1)
  for (const env of [{ SHARE_V2_PAGES: '1' }, { PROFILE_PAGES: '1' }]) {
    const run = make({ env: { ...env, SHARE_STORAGE_BUCKETS: BUCKET } })
    const file = await fileOf(run)
    const response = await get(run, KEY, file)
    assert.equal(response.status, 200); assert.equal(response.headers.get('x-robots-tag'), 'noindex')
    const picture = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
    assert.deepEqual([picture.format, picture.width, picture.height], ['jpeg', 1200, 630])
    assert.equal(run.fetched.length, 3)
    for (const [key, name, query] of [[KEY, '0000000000.jpg'], [KEY, 'x.jpg'], ['zzzzzzzz', file], [USER, file], [KEY, file, '?a=1']]) {
      const refused = await get(run, key, name, query)
      assert.equal(refused.status, 404, `${key} ${name}`); assert.equal((await refused.arrayBuffer()).byteLength, 0)
    }
    assert.equal(run.fetched.length, 3, 'a refused address fetches nothing')
    // A photo that cannot be fetched is an error, never a picture with a hole.
    run.state.fetch = async () => new Response(null, { status: 404 })
    assert.equal((await get(run, KEY, file)).status, 503)
  }
  const file = await fileOf(make())
  for (const [path, value] of [[`users/${USER}`, user({ accountStatus: 'held' })], [`users/${USER}/private/age`, { birthYear: 2010 }]]) {
    const run = make(); run.seed.set(path, value)
    assert.equal((await get(run, KEY, file)).status, 404, path); assert.deepEqual(run.fetched, [])
  }
  const off = make({ env: {} })
  assert.equal((await get(off, KEY, file)).status, 404); assert.deepEqual(off.reads, [])
})

test('PROFILE_PAGES=1 opens the profile page and its photo, and leaves the place and meal pages off', async () => {
  const run = lane({ env: { PROFILE_PAGES: '1', SHARE_STORAGE_BUCKETS: BUCKET } })
  assert.match((await open(run)).html, /<h1>Dewi Lestari<\/h1>/)
  assert.equal((await run.page(PLACE_ROUTE, { locale: 'en', slug: 'warung-bu-sri-abc123' })).thrown, 'NOT_FOUND')
  assert.equal((await run.page(MEAL_ROUTE, { locale: 'en', id: MEAL })).thrown, 'NOT_FOUND')
  const { profilePagesOn, shareV2PagesOn } = run.load('lib/share-v2.ts')
  assert.deepEqual([profilePagesOn(), shareV2PagesOn()], [true, false])
  for (const value of ['', '0', 'true', 'on']) assert.equal(lane({ env: { PROFILE_PAGES: value } }).load('lib/share-v2.ts').profilePagesOn(), false, value)
})

test('with the switch off there is no profile page: a 404 and not one read', async () => {
  for (const env of [{}, { SHARE_V2_PAGES: '0' }, { SHARE_V2_PAGES: 'true' }, { PROFILE_PAGES: '0' }, { PROFILE_PAGES: 'true' }]) {
    const run = lane({ env })
    const mod = run.load(PROFILE_ROUTE)
    const props = { params: Promise.resolve({ locale: 'en', slug: SLUG }) }
    assert.deepEqual(await mod.generateMetadata(props), { robots: { index: false, follow: false } })
    await assert.rejects(mod.default(props), /NOT_FOUND/)
    assert.equal(run.reads.length, 0)
  }
})

test('profile links are in no sitemap or directory, and avatars come only from Makan\'s own storage', async () => {
  // The loader itself refuses a key that is not a key, so no caller can make it read another path.
  for (const key of ['users/x', '../users', 'K3F9Q2X7', 'short', '', `${KEY}/x`]) {
    const run = lane()
    assert.equal(await run.load(DATA).loadPublicProfileData(run.db, key, 2026), null, key)
    assert.equal(run.reads.length, 0, key)
  }
  assert.doesNotMatch(readFileSync('app/sitemap.ts', 'utf8'), /getPublicProfile|publicProfileKeys|\/u\//)
  const api = lane().load(DATA)
  assert.equal(api.profileKey(SLUG), KEY)
  assert.equal(api.storagePhoto(storage), storage)
  for (const value of ['https://example.com/photo.jpg', storage.replace('https://', 'http://'), storage.replace('.com/', '.com.evil.test/'), storage.replace('https://', 'https://user@'), storage.replace(BUCKET, 'another-project.firebasestorage.app'), '/redesign/prawns.jpg']) assert.equal(api.storagePhoto(value), '', value)
})

test('a chosen user_ handle is a handle, and an empty photoURL falls back to avatar_url', async () => {
  const run = lane(); run.seed.set(`users/${USER}`, user({ username: 'user_joe', photoURL: '', avatar_url: `${storage}?avatar` }))
  const profile = await run.load(DATA).loadPublicProfileData(run.db, KEY, 2026)
  assert.equal(profile.handle, 'user_joe'); assert.equal(profile.avatar, `${storage}?avatar`)
  assert.equal(PLACE.length > 0, true)
})

test('an account that is being deleted gets the gone page: the deletion fence, read with the account', async () => {
  const run = lane(); run.seed.set(fence(USER), { createdAt: 1 })
  assertGone(await open(run), 'fenced')
  assert.equal(run.reads.length, 4)
  assert.ok(run.reads.includes(fence(USER)))
})

test('a photo of the owner from outside Makan\'s storage is not loaded: the page shows their initials', async () => {
  const run = lane(); run.seed.set(`users/${USER}`, user({ photoURL: 'https://example.com/avatar-sentinel.jpg', avatar_url: storage.replace(BUCKET, 'another-project.firebasestorage.app') + '?avatar-sentinel' }))
  const out = await open(run)
  assert.match(out.html, /<div class="avatar avatarAddMe">DL<\/div>/)
  assert.doesNotMatch(out.text, /avatar-sentinel|example\.com|another-project/)
})

test('a request that did not come through the proxy is a 404 that reads nothing, even with the switch on', async () => {
  for (const headers of [{}, { 'x-makan-share-v2': '1' }, { 'x-makan-share-v2': '0' }, { 'x-makan-share-v2': 'true' }, { 'x-makan-share-v2': 'a'.repeat(64) }]) {
    const run = lane(); run.state.headers = headers
    const mod = run.load(PROFILE_ROUTE)
    const props = { params: Promise.resolve({ locale: 'en', slug: SLUG }) }
    assert.deepEqual(await mod.generateMetadata(props), { robots: { index: false, follow: false } })
    await assert.rejects(mod.default(props), /NOT_FOUND/)
    assert.equal(run.reads.length, 0)
  }
  // An address with a dot never passes proxy.ts (its matcher skips them), so it can never carry the mark. And it names
  // no profile: even on a request the proxy did rewrite, a dotted slug is the gone page and reads nothing.
  const dotted = lane()
  assertGone(await open(dotted, 'en', `dewi.l-${KEY}`), 'dotted'); assert.equal(dotted.reads.length, 0)
})
