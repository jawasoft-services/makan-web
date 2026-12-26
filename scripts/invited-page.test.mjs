import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { lane, PLACE, DINERS, place, venue, storage } from './share-v2-test-lane.mjs'

// RM21305 — the page a friend opens from the app's "Who are you taking?" step: /places/<slug>?src=invite&d=<dish>.
const { NextRequest } = createRequire(import.meta.url)('next/server')
const ROUTE = 'app/[locale]/share-v2/invited/[slug]/[dish]/page.tsx'
const SLUG = venue.slug, DISH = 'Nasi campur'
const link = (id, uid, name = DISH, extra = {}) => [`dishMemberships/${id}`, { uid, placeId: PLACE, name, dishIsDrink: false, ...extra }]
/** The place's second meal shows the dish; the first shows another one. */
function ready(change = () => {}) {
  const run = lane({ env: {} }); run.useCache()
  run.seed.set(...link('place-meal-1', DINERS[0], 'Sate lilit')); run.seed.set(...link('place-meal-2', DINERS[1]))
  change(run)
  return run
}
const open = (run, { locale = 'en', slug = SLUG, dish = 'nasi-campur' } = {}) => run.page(ROUTE, { locale, slug, dish })

test('the dish, the place, its own photo, one app button and directions, in the approved words', async () => {
  const en = await open(ready())
  assert.match(en.html, /<h1[^>]*>Nasi campur<\/h1><p class="under">Warung Bu Sri, Pererenan<\/p>/)
  assert.match(en.html, /src="\/api\/photo\/place-meal-2\/720"/)
  assert.match(en.html, />Find my order here<\/a>/); assert.match(en.html, />Directions<\/a>/)
  assert.match(en.html, /After you install, Makan opens this page\./)
  const id = await open(ready(), { locale: 'id' })
  assert.match(id.html, />Cari pesananku di sini<\/a>/); assert.match(id.html, />Petunjuk arah<\/a>/)
  assert.match(id.html, /Setelah kamu memasangnya, Makan membuka halaman ini\./)
})

test('nobody is named, no caption is shown and no Storage address leaves the server', async () => {
  const out = await open(ready())
  assert.doesNotMatch(out.text, /diner_handle|CAPTION|HOLDER|Maître|firebasestorage|token=/)
})

test('the preview: the dish at the place, with that dish\'s photo, never indexed, and its own address', async () => {
  const { metadata } = await open(ready())
  assert.equal(metadata.title, 'Nasi campur at Warung Bu Sri · Makan')
  assert.equal(metadata.openGraph.images[0].url, 'https://www.makanofficial.com/api/photo/place-meal-2/720.jpg')
  assert.equal(metadata.openGraph.url, `https://www.makanofficial.com/places/${SLUG}?src=invite&d=nasi-campur`)
  assert.equal(metadata.robots.index, false)
  const id = (await open(ready(), { locale: 'id' })).metadata
  assert.equal(id.title, 'Nasi campur di Warung Bu Sri · Makan')
  assert.equal(id.openGraph.url, `https://www.makanofficial.com/id/places/${SLUG}?src=invite&d=nasi-campur`)
})

test('a dish the place\'s public meals do not show is never repeated from the link: the place stands alone, with no photo', async () => {
  const cases = {
    'made-up words': [() => {}, 'free-money-here'],
    'a link being taken back': [run => run.seed.set(...link('place-meal-2', DINERS[1], DISH, { retracting: true }))],
    'a drink': [run => run.seed.set(...link('place-meal-2', DINERS[1], DISH, { dishIsDrink: true }))],
    'another place\'s dish': [run => run.seed.set(...link('place-meal-2', DINERS[1], DISH, { placeId: 'ChIJanotherplace1' }))],
    'a link by someone who is not the meal\'s diner': [run => run.seed.set(...link('place-meal-2', 'somebody-else'))],
    'a diner too young to be shown': [run => run.seed.set(`users/${DINERS[1]}/private/age`, { birthYear: 2015 })],
    'no public meals': [run => { run.state.place = place({ meals: [] }) }],
    'a failed read': [run => run.failures.add('dishMemberships/place-meal-2')],
  }
  for (const [name, [change, dish]] of Object.entries(cases)) {
    const out = await open(ready(change), { dish })
    assert.match(out.html, /<h1[^>]*>Warung Bu Sri<\/h1><p class="under">Pererenan<\/p>/, name)
    assert.doesNotMatch(out.html, /<img|money|Nasi campur/i, name)
    assert.equal(out.metadata.title, 'Warung Bu Sri on Makan', name)
    assert.equal(out.metadata.openGraph.images[0].url, 'https://www.makanofficial.com/opengraph-image', name)
  }
})

test('made-up dishes cost no extra reads: the place\'s dishes are read once for every link', async () => {
  const run = ready()
  await open(run)
  run.reads.length = 0
  for (const dish of ['sate-lilit', 'a', 'b', 'c']) await open(run, { dish })
  assert.deepEqual(run.reads, [])
})

test('an unknown place is a 404, and a renamed place sends the friend on with the dish', async () => {
  assert.equal((await open(ready(), { slug: 'nowhere-ffffff' })).thrown, 'NOT_FOUND')
  // Metadata is asked first and must not throw; the page itself redirects.
  assert.equal((await open(ready(), { slug: 'old-name-abc123' })).thrown, `REDIRECT_308:/places/${SLUG}?src=invite&d=nasi-campur`)
  assert.equal((await open(ready(), { slug: 'old-name-abc123', locale: 'id' })).thrown, `REDIRECT_308:/id/places/${SLUG}?src=invite&d=nasi-campur`)
})

test('without the proxy\'s mark the page is a 404 that reads nothing', async () => {
  const run = ready(); run.state.headers = {}
  assert.equal((await open(run)).thrown, 'NOT_FOUND')
  assert.deepEqual(run.reads, [])
})

function answer(path, env = {}, host = 'www.makanofficial.com') {
  const response = lane({ env }).load('proxy.ts').proxy(new NextRequest(`https://www.makanofficial.com${path}`, { headers: { host } }))
  const rewrite = response.headers.get('x-middleware-rewrite')
  return { status: response.status, location: response.headers.get('location'), path: rewrite && new URL(rewrite).pathname, robots: response.headers.get('x-robots-tag') }
}

test('the proxy opens the page for a restaurant link with a dish, whatever the share switches say', () => {
  for (const env of [{}, { SHARE_V2_PAGES: '1' }, { PROFILE_PAGES: '1' }]) {
    const en = answer(`/places/${SLUG}?src=invite&d=nasi-campur`, env)
    assert.deepEqual([en.path, en.robots, en.location], [`/en/share-v2/invited/${SLUG}/nasi-campur`, 'noindex, follow', null])
    assert.equal(answer(`/id/places/${SLUG}?src=invite&d=nasi-campur`, env).path, `/id/share-v2/invited/${SLUG}/nasi-campur`)
  }
  assert.equal(answer(`/places/${SLUG}?d=${encodeURIComponent('crème-brûlée')}`).path, `/en/share-v2/invited/${SLUG}/${encodeURIComponent('crème-brûlée')}`)
  // The address without www moves first, and keeps the dish.
  assert.equal(answer(`/places/${SLUG}?src=invite&d=nasi-campur`, {}, 'makanofficial.com').location, `https://www.makanofficial.com/places/${SLUG}?src=invite&d=nasi-campur`)
})

test('every other restaurant address, and a dish that is not one plain word list, stays with the normal page', () => {
  const normal = answer(`/places/${SLUG}`)
  for (const query of ['?src=invite', '?d=', '?d=..%2F..%2Fu', '?d=a%20b', '?d=%3Cb%3E', '?d=-a', `?d=${'a'.repeat(81)}`, '?D=x']) assert.deepEqual(answer(`/places/${SLUG}${query}`), normal, query)
  for (const path of ['/places?d=x', '/places/Not-Canonical?d=x', '/meal/meal-0001?d=x', '/standings?d=x']) assert.doesNotMatch(String(answer(path).path), /invited/, path)
  assert.equal(answer(`/share-v2/invited/${SLUG}/nasi-campur`).path, '/en/share-v2-unknown')
})

test('the button: Android opens the app or Google Play, an iPhone copies the link and opens the App Store; both count as an invite', () => {
  const went = [], copied = []
  const button = agent => {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: agent, clipboard: { writeText: async text => { copied.push(text) } } } })
    globalThis.window = { location: { set href(value) { went.push(value) } } }
    const { FollowButton } = lane().load('components/share/ShareActions.tsx')
    return FollowButton({ link: `https://www.makanofficial.com/places/${SLUG}?src=invite&d=nasi-campur`, appPath: `places/${SLUG}`, appPage: '/app', label: 'x', className: 'c', surface: 'dish-invite' })
  }
  const press = async agent => { let stopped = false; button(agent).props.onClick({ preventDefault: () => { stopped = true } }); await new Promise(resolve => setTimeout(resolve)); return stopped }
  return (async () => {
    assert.equal(await press('Android 16'), true)
    assert.match(went[0], new RegExp(`^intent://places/${SLUG}#Intent;scheme=makanapp;package=com\\.makanofficial\\.makanapp;`))
    const play = new URL(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(went[0])[1])).searchParams.get('referrer')
    assert.match(play, /utm_medium=dish-invite&utm_campaign=dish_invite/)
    assert.equal(new URLSearchParams(play).get('l'), `https://www.makanofficial.com/places/${SLUG}?src=invite&d=nasi-campur`)
    assert.equal(await press('iPhone'), true)
    assert.deepEqual(copied, [`https://www.makanofficial.com/places/${SLUG}?src=invite&d=nasi-campur`])
    assert.match(went[1], /apps\.apple\.com/)
    assert.equal(await press('Macintosh'), false)
  })()
})

test('Google Analytics never runs on an invite, so no cookie banner covers its buttons; the normal page is unchanged', () => {
  const { isInvitedLink } = lane().load('lib/analytics-url.ts')
  assert.equal(isInvitedLink(`/places/${SLUG}`, '?src=invite&d=nasi-campur'), true)
  assert.equal(isInvitedLink(`/id/places/${SLUG}`, '?d=nasi-campur'), true)
  for (const [path, search] of [[`/places/${SLUG}`, ''], [`/places/${SLUG}`, '?src=invite'], ['/places', '?d=x'], ['/standings/x', '?d=x']]) assert.equal(isInvitedLink(path, search), false)
})

test('the fixture lane shows the page too', async () => {
  const run = lane({ fixtures: true })
  const base = run.load('lib/website-fixtures.ts').fixtureDirectory()[0]
  const out = await run.page(ROUTE, { locale: 'en', slug: base.slug, dish: 'harissa-prawns' })
  assert.match(out.html, /<h1[^>]*>Harissa prawns<\/h1>/)
  assert.doesNotMatch(out.html, new RegExp(storage))
})
