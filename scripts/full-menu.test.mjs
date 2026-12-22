import assert from 'node:assert/strict'
import test from 'node:test'
import { lane, PLACE, BUCKET } from './share-v2-test-lane.mjs'

// RM21300: the full menu on the website. The real lookup and routes run against the lane's fake Firestore; the PDF comes
// from `state.fetch`, never the network.
const MENU = `fullMenus/${PLACE}`, SWITCH = 'fullMenuPublic/config', VERSION = 'abcdefghij0123456789'
const file = (place = PLACE) => `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/fullMenus%2F${place}%2F${VERSION}%2Fmenu.pdf?alt=media&token=t`
const live = (extra = {}) => ({ status: 'live', source: 'diner', version: VERSION, addedAt: { toDate: () => new Date('2026-12-22T04:00:00Z') }, pages: [], pdfUrl: file(), ...extra })

function site(menu = live(), on = true) {
  const run = lane()
  if (on) run.seed.set(SWITCH, { on: true })
  if (menu) run.seed.set(MENU, menu)
  run.added = []
  run.rows = new Map()
  const { doc } = run.db
  run.db.doc = (path) => (path.startsWith('reports/')
    ? { get: async () => ({ exists: run.rows.has(path) && !run.racing, get: (key) => run.rows.get(path)?.[key], updateTime: { toMillis: () => 7 } }),
      create: async (row) => {
        if (run.rows.has(path)) throw Object.assign(new Error('exists'), { code: 6 })
        run.rows.set(path, row)
        run.added.push(row)
      } } : doc(path))
  run.db.runTransaction = async (fn) => fn({ get: async () => ({ get: () => 0 }), set: () => undefined })
  run.fetched = []
  run.state.fetch = async (url) => { run.fetched.push(String(url)); return new Response('%PDF-1.4', { headers: { 'content-length': '8' } }) }
  return run
}
const open = (run, place = PLACE, query = '', version = VERSION) => run.load('app/api/menu/[placeId]/[version]/route.ts')
  .GET(new Request(`https://www.makanofficial.com/api/menu/${place}/${version}${query}`), { params: Promise.resolve({ placeId: place, version }) })
const send = (run, body = {}, headers = {}) => run.load('app/api/menu-report/route.ts').POST(new Request('https://www.makanofficial.com/api/menu-report', {
  method: 'POST', headers: { origin: 'https://www.makanofficial.com', 'content-type': 'application/json', ...headers },
  body: JSON.stringify({ placeId: PLACE, version: VERSION, reason: 'wrong_or_old', ...body }),
}))

test('off: only the switch is read, once, and there is no menu, no file and no report', async () => {
  const run = site(live(), false)
  assert.equal(await run.load('lib/full-menu.ts').getPageMenu(PLACE), null)
  assert.equal((await open(run)).status, 404)
  assert.equal((await send(run)).status, 200)
  assert.deepEqual(run.reads, [SWITCH])
  assert.deepEqual([run.fetched, run.added], [[], []])
})

test('the page is told the month and version, never the Storage address', async () => {
  assert.deepEqual(await site().load('lib/full-menu.ts').getPageMenu(PLACE), { version: VERSION, addedAt: '2026-12-22T04:00:00.000Z', fromPdf: false })
  assert.equal((await site(live({ source: 'owner', fromPdf: true })).load('lib/full-menu.ts').getPageMenu(PLACE)).fromPdf, true)
})

test('the PDF opens in the browser and is never listed by a search engine', async () => {
  const run = site()
  const response = await open(run)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.equal(response.headers.get('content-disposition'), 'inline; filename="menu.pdf"')
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.headers.get('cache-control'), 'public, max-age=60, s-maxage=60')
  assert.equal(await response.text(), '%PDF-1.4')
  assert.deepEqual(run.fetched, [file()])
})

test('hidden, removed, another place\'s file, another host, a query or a strange id: nothing opens', async () => {
  for (const menu of [null, { status: 'hidden', source: 'diner' }, { status: 'closed' }, live({ pdfUrl: file('other') }), live({ pdfUrl: 'https://evil.example/o/fullMenus%2F' + PLACE + '%2Fmenu.pdf' })]) {
    const run = site(menu)
    const response = await open(run)
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.deepEqual(run.fetched, [])
  }
  assert.equal((await open(site(), PLACE, '?x=1')).status, 404)
  assert.equal((await open(site(), '../users')).status, 404)
  const replaced = site()
  assert.equal((await open(replaced, PLACE, '', 'the-version-before')).status, 404)
  assert.deepEqual(replaced.fetched, [])
})

test('a failed read or download is a plain error on the file, and no menu on the page', async () => {
  const run = site()
  run.failures.add(MENU)
  assert.equal((await open(run)).status, 503)
  assert.equal(await run.load('lib/full-menu.ts').getPageMenu(PLACE), null)
  const broken = site()
  broken.state.fetch = async () => new Response(null, { status: 403 })
  assert.equal((await open(broken)).status, 503)
})

test('a report is one row in the shape the app writes, with nothing about the visitor', async () => {
  const run = site()
  assert.equal((await send(run, { reason: 'person_visible' }, { 'x-forwarded-for': '203.0.113.9' })).status, 200)
  const [{ createdAt, ...row }] = run.added
  assert.ok(Object.prototype.toString.call(createdAt) === '[object Date]')
  assert.deepEqual(row, { reporterUid: 'website', targetType: 'menu', targetId: `${PLACE}_${VERSION}`, reason: 'person_visible', note: '', username: '', status: 'pending' })
})

test('a day full of other reports still takes one about a person', async () => {
  const run = site()
  run.db.runTransaction = async (fn) => fn({ get: async () => ({ get: (kind) => (kind === 'menuReport' ? 30 : 0) }), set: () => undefined })
  assert.equal((await send(run)).status, 429)
  assert.equal((await send(run, { reason: 'person_visible' })).status, 200)
  assert.equal(run.added.length, 1)
})

test('a report the team has closed does not swallow the next one that day; two at once are one row', async () => {
  const run = site()
  const from = (n) => ({ 'x-forwarded-for': `203.0.113.${n}` })
  await send(run, {}, from(1))
  run.added[0].status = 'resolved'
  assert.equal((await send(run, {}, from(2))).status, 200)
  assert.equal((await send(run, {}, from(3))).status, 200)
  assert.equal(run.added.length, 2)
  const race = site()
  await send(race, {}, from(4))
  race.racing = true
  assert.equal((await send(race, {}, from(5))).status, 200)
  assert.equal(race.added.length, 1)
})

test('a report is refused from another site, for another reason, over the limit; an old version or a filled trap writes nothing', async () => {
  const run = site()
  assert.equal((await send(run, {}, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })).status, 403)
  const from = (n) => ({ 'x-forwarded-for': `203.0.113.${n}` })
  assert.equal((await send(run, { reason: 'spam_scam' }, from(1))).status, 400)
  assert.equal((await send(run, { placeId: 'a/b' }, from(2))).status, 400)
  assert.equal((await send(run, { version: 'old' }, from(3))).status, 200)
  assert.equal((await send(run, { website: 'x' }, from(4))).status, 200)
  assert.deepEqual(run.added, [])
  for (let i = 0; i < 3; i++) assert.equal((await send(run, {}, from(5))).status, 200)
  assert.equal((await send(run, {}, from(5))).status, 429)
  // The same menu and reason on the same day is one row; another reason is its own.
  assert.equal(run.added.length, 1)
  assert.equal((await send(run, { reason: 'other' }, from(6))).status, 200)
  assert.equal(run.added.length, 2)
})
