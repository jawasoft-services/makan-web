import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import { lane } from './share-v2-test-lane.mjs'

// RM20616 venue onboarding D, website part W: the claim link (with any join) survives the install, /claim/find goes to
// the partner page's Find, and an open join link shows the app's join title and opens the join in the app.
const CLAIM_ROUTE = 'app/[locale]/claim/[token]/page.tsx'
const CLAIM = 'kilo-seminyak-a1b2c3'
const PLACE = 'ChIJkiloseminyak01'
const INVITE_TOKEN = 'AbCdEfGhIjKlMnOpQrStUv' // 22 characters, as the server mints it
const OWNER_JOIN = `o_${INVITE_TOKEN}`
const HELPER_JOIN = `h_${INVITE_TOKEN}`
const sha = value => createHash('sha256').update(value).digest('hex')
const at = ms => ({ toMillis: () => ms })

/** The app's own reading of a Play referrer (munchies-rn utils/firstOpenLink.ts targetFromPlayReferrer). */
const appLinkFromReferrer = referrer => {
  const pair = referrer.split('&').find(part => part.startsWith('l='))
  return pair ? decodeURIComponent(pair.slice(2)) : null
}

function claimLane({ claimed = false } = {}) {
  const run = lane()
  const future = run.state.clock + 86_400_000
  run.seed.set(`claimLinks/${CLAIM}`, { placeId: PLACE, displayName: 'Kilo Seminyak', area: 'Seminyak' })
  run.seed.set(`restaurants/${PLACE}`, { displayName: 'Kilo Seminyak', publicMealCount: 3 })
  if (claimed) run.seed.set('businesses/kilo', { placeProviderId: PLACE })
  run.seed.set(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`, {
    status: 'open', claimToken: CLAIM, placeId: PLACE, createdBy: 'admin-uid', inviterFirstName: 'Wayan', expiresAt: at(future),
  })
  run.seed.set('teamInvites/invite-1', {
    kind: 'link', silent: false, status: 'open', placeId: PLACE, tokenHash: sha(`team-invite\n${INVITE_TOKEN}`),
    inviterFirstName: 'Bruno', inviterUid: 'owner-uid', expiresAt: at(future),
  })
  run.state.place = null
  return run
}

async function render(run, locale, token, query = {}) {
  run.nextRequest(); run.useCache()
  const mod = run.load(CLAIM_ROUTE)
  try {
    return { html: (await import('react-dom/server')).renderToStaticMarkup(await mod.default({ params: Promise.resolve({ locale, token }), searchParams: Promise.resolve(query) })), thrown: null }
  } catch (error) {
    return { html: '', thrown: error.message }
  }
}

const hrefs = html => [...html.matchAll(/href="([^"]*)"/g)].map(match => match[1].replaceAll('&amp;', '&'))

test('the claim store link on Android carries l=<claim link> with its join beside the claim campaign', () => {
  const run = lane()
  const { playUrlWithLink } = run.load('lib/carry-link.ts')
  const { claimCarryLink } = run.load('lib/claim-join.ts')
  const link = claimCarryLink(CLAIM, OWNER_JOIN)
  assert.equal(link, `https://www.makanofficial.com/claim/${CLAIM}?join=${OWNER_JOIN}`)
  const referrer = new URL(playUrlWithLink(link, 'claim')).searchParams.get('referrer')
  assert.ok(referrer.startsWith('utm_source=web&utm_medium=claim&utm_campaign=claim&l='), referrer)
  assert.equal(appLinkFromReferrer(referrer), link)
  // Without a surface the referrer is the l= pair alone, as the restaurant and invite pages send it.
  assert.equal(new URL(playUrlWithLink(link)).searchParams.get('referrer'), `l=${encodeURIComponent(link)}`)
})

test('goToStoreWithLink: Android opens Play with the link, iPhone copies it and opens the App Store, a computer does nothing', async () => {
  const run = lane()
  const { goToStoreWithLink } = run.load('lib/carry-link.ts')
  const { APP_STORE_URL } = run.load('lib/links.ts')
  const link = `https://www.makanofficial.com/claim/${CLAIM}?join=${HELPER_JOIN}`
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const play = (userAgent, copied) => {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent, clipboard: { writeText: async text => { copied.push(text) } } } })
    globalThis.window = { location: { href: '' } }
  }
  try {
    const copied = []
    play('Mozilla/5.0 (Linux; Android 14; Pixel 8)', copied)
    assert.equal(await goToStoreWithLink(link, 'claim'), true)
    assert.equal(appLinkFromReferrer(new URL(window.location.href).searchParams.get('referrer')), link)
    assert.deepEqual(copied, [])

    play('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', copied)
    assert.equal(await goToStoreWithLink(link, 'claim'), true)
    assert.deepEqual(copied, [link])
    assert.equal(window.location.href, APP_STORE_URL)

    play('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', copied)
    assert.equal(await goToStoreWithLink(link, 'claim'), false)
    assert.equal(window.location.href, '')
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
    delete globalThis.window
  }
})

test('only a join of the app\'s shape is carried; anything else is dropped from both links', () => {
  const { claimJoin, claimAppLink, claimCarryLink } = lane().load('lib/claim-join.ts')
  for (const bad of ['x_AbCdEfGhIjKlMnOpQrStUv', 'o_short', 'o_has space here!!!!!!', ['o_AbCdEfGhIjKlMnOpQrStUv'], undefined, '']) {
    assert.equal(claimJoin(bad), null, String(bad))
    assert.equal(claimAppLink(CLAIM, bad), `makanapp://claim/${CLAIM}`)
    assert.equal(claimCarryLink(CLAIM, bad), `https://www.makanofficial.com/claim/${CLAIM}`)
  }
  assert.equal(claimAppLink(CLAIM, OWNER_JOIN), `makanapp://claim/${CLAIM}?join=${OWNER_JOIN}`)
})

test('/claim/find and /id/claim/find go to the partner page\'s Find in their own language, with no read', async () => {
  for (const [locale, target] of [['en', '/partner#find'], ['id', '/id/partner#find']]) {
    const run = claimLane()
    const { thrown } = await render(run, locale, 'find')
    assert.equal(thrown, `REDIRECT_307:${target}`)
    assert.deepEqual(run.reads, [])
  }
})

test('an open owner invite shows the app\'s join title in each language and opens the join in the app', async () => {
  for (const [locale, title] of [['en', 'Wayan added you to Kilo Seminyak'], ['id', 'Wayan menambahkanmu ke Kilo Seminyak']]) {
    const run = claimLane()
    const { html, thrown } = await render(run, locale, CLAIM, { join: OWNER_JOIN })
    assert.equal(thrown, null)
    assert.match(html, new RegExp(`<h1[^>]*>${title}</h1>`))
    assert.ok(hrefs(html).includes(`makanapp://claim/${CLAIM}?join=${OWNER_JOIN}`))
    // The owner invite leaves off the claim body and the how-it-works line (B8: no body on an owner join).
    assert.doesNotMatch(html, /It&#x27;s free|Gratis|We check every claim|Kami memeriksa/)
    // The join is never logged.
    assert.ok(!run.logs.some(line => line.includes(INVITE_TOKEN)))
  }
})

test('an open helper invite on a claimed venue shows the join, not the "already claimed" page', async () => {
  const run = claimLane({ claimed: true })
  const { html } = await render(run, 'en', CLAIM, { join: HELPER_JOIN })
  assert.match(html, /<h1[^>]*>Bruno added you to Kilo Seminyak<\/h1>/)
  assert.doesNotMatch(html, /already claimed|Tell us/)
  assert.ok(hrefs(html).includes(`makanapp://claim/${CLAIM}?join=${HELPER_JOIN}`))
})

test('a join that is not open shows the venue as it is, and the join still rides to the app, which checks it again', async () => {
  const cases = [
    ['used', run => run.seed.set(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`, { status: 'used', claimToken: CLAIM, createdBy: 'a', expiresAt: at(run.state.clock + 1000) })],
    ['expired', run => run.seed.set(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`, { status: 'open', claimToken: CLAIM, createdBy: 'a', expiresAt: at(run.state.clock - 1) })],
    ['another venue', run => run.seed.set(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`, { status: 'open', claimToken: 'other-venue-abcdef', createdBy: 'a', expiresAt: at(run.state.clock + 1000) })],
    ['unknown', run => run.seed.delete(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`)],
    ['unreadable', run => run.failures.add(`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`)],
  ]
  for (const [name, setUp] of cases) {
    const run = claimLane()
    setUp(run)
    const { html, thrown } = await render(run, 'en', CLAIM, { join: OWNER_JOIN })
    assert.equal(thrown, null, name)
    assert.match(html, /<h1[^>]*>Claim Kilo Seminyak on Makan<\/h1>/, name)
    assert.ok(hrefs(html).includes(`makanapp://claim/${CLAIM}?join=${OWNER_JOIN}`), name)
  }
  // A plain claim link reads no invite at all.
  const run = claimLane()
  const { html } = await render(run, 'en', CLAIM)
  assert.ok(hrefs(html).includes(`makanapp://claim/${CLAIM}`))
  assert.ok(!run.reads.some(path => path.startsWith('ownerInvites/') || path.startsWith('teamInvites/')))
})

test('an invite is read once per five minutes, by its hash only', async () => {
  const run = claimLane()
  await render(run, 'en', CLAIM, { join: OWNER_JOIN })
  await render(run, 'en', CLAIM, { join: OWNER_JOIN })
  const inviteReads = run.reads.filter(path => path.startsWith('ownerInvites/'))
  assert.deepEqual(inviteReads, [`ownerInvites/${sha(`owner-invite\n${INVITE_TOKEN}`)}`])
  assert.ok(!run.reads.some(path => path.includes(INVITE_TOKEN)))
})

test('analytics never sees the join: the claim page\'s counted address drops the query', () => {
  const { redactAnalyticsUrl, isHandoffPath } = lane().load('lib/analytics-url.ts')
  for (const prefix of ['', '/id']) {
    assert.equal(redactAnalyticsUrl(`https://www.makanofficial.com${prefix}/claim/${CLAIM}?join=${OWNER_JOIN}`), `https://www.makanofficial.com${prefix}/claim/redacted`)
    assert.equal(isHandoffPath(`${prefix}/claim/${CLAIM}`), true)
  }
})
