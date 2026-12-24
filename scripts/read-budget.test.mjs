import assert from 'node:assert/strict'
import test from 'node:test'

import { lane, SIZES } from './read-cost-lane.mjs'

// RM20616 read cost (16 Dec 2026): page renders read the cron's stored aggregates, never a collection scan,
// even when Next's data cache misses every time (as it did in production from 11 Dec); the cron reads meals once.
const HOUR = 60 * 60 * 1000
const cronOf = run => {
  const route = run.load('app/api/cron/aggregates/route.ts')
  return () => route.GET(new Request('http://lane/api/cron/aggregates', { headers: { authorization: 'Bearer lane-secret' } }))
}
const copy = value => JSON.parse(JSON.stringify(value))

async function seededAfterCron() {
  const run = lane({ start: Date.UTC(2026, 11, 16, 12, 0) })
  run.seed()
  const response = await cronOf(run)()
  assert.equal(response.status, 200)
  return run
}

function placeRenderer(server) {
  const places = server.load('lib/place-directory.ts'), standings = server.load('lib/eat-standings.ts'), maitred = server.load('lib/maitred.ts')
  return async slug => {
    const place = await places.getDirectoryPlace(slug)
    await standings.getEatStandings()
    await places.getPlaceIndex()
    if (place) await maitred.getMaitredStateAt(place.placeId)
    return place
  }
}

test('the cron reads meals and restaurants once a run, and an unchanged hour writes only the heartbeat', async () => {
  const run = lane({ start: Date.UTC(2026, 11, 16, 12, 0) })
  run.seed()
  const cron = cronOf(run)
  const first = await run.measure(cron)
  // One meals scan, plus the 30-day count (6 reads) and the Maître d' photo checks.
  assert.ok(first.by.meals < SIZES.meals + 100, `meals reads ${first.by.meals}`)
  run.writes.count = 0
  run.clock.now += HOUR
  await cron()
  assert.ok(run.writes.count <= 2, `unchanged run wrote ${run.writes.count}`)
  assert.equal(run.data.get('webAggregates/publicVenues').count, SIZES.restaurants - Math.ceil(SIZES.restaurants / 97))
})

test('one meals read gives the same standings, directory and statistics as three', async () => {
  const run = lane({ start: Date.UTC(2026, 11, 16, 12, 0) })
  run.seed()
  const compute = run.load('lib/aggregates/compute.ts')
  const meals = await compute.readCronMeals(run.db)
  const strip = standings => ({ ...copy(standings), computedAt: null })
  assert.deepEqual(strip(await compute.computeEatStandings(run.db, meals)), strip(await compute.computeEatStandings(run.db)))
  assert.deepEqual(copy(await compute.computePlaceStats(run.db, meals)), copy(await compute.computePlaceStats(run.db)))
  assert.deepEqual(copy(await compute.computePlaceDirectory(run.db, [], { meals })), copy(await compute.computePlaceDirectory(run.db)))
})

test('a place render never scans restaurants or meals, even when every data cache misses', async () => {
  const run = await seededAfterCron()
  const slugs = (await run.load('lib/place-directory.ts').getPlaceIndex()).map(entry => entry.slug)
  run.clock.now += 5 * 60 * 1000
  const server = lane({ from: run })
  const render = placeRenderer(server)
  const first = await server.measure(() => render(slugs[3]))
  // A new server: the stored aggregates once, and the five-minute Maître d' check (one lookup per standing).
  assert.ok((first.by.restaurants ?? 0) <= SIZES.standings, `restaurants ${first.by.restaurants}`)
  assert.ok((first.by.meals ?? 0) < 100, `meals ${first.by.meals}`)
  server.clock.now += 2000
  const second = await server.measure(() => render(slugs[4]))
  assert.deepEqual(second.by, { webAggregates: 1 }, 'a warm render reads only its own place document')
})

test('a place with a Makan pick and no meals opens by its address only, without a scan', async () => {
  const run = lane({ start: Date.UTC(2026, 11, 16, 12, 0) })
  const { placeId } = run.seed()
  const [picked, plain, optedOut] = [800, 801, 802].map(placeId)
  const set = (id, more) => run.data.set(`restaurants/${id}`, { ...run.data.get(`restaurants/${id}`), ...more })
  set(picked, { makanPick: { name: 'Sate Ayam' } })
  set(optedOut, { makanPick: { name: 'Sate Ayam' }, dishNamesPolicy: 'venue_opt_out' })
  assert.equal((await cronOf(run)()).status, 200)
  run.clock.now += 5 * 60 * 1000
  const server = lane({ from: run }), places = server.load('lib/place-directory.ts'), { placeSlug } = server.load('lib/slug.ts')
  await placeRenderer(server)((await places.getPlaceIndex())[0].slug)
  server.clock.now += 2000
  let place
  const reads = await server.measure(async () => { place = await placeRenderer(server)(placeSlug('Venue 800', picked)) })
  assert.equal(place.name, 'Venue 800')
  assert.equal(place.publicMealCount, 0)
  assert.equal(place.indexable, false)
  assert.equal(place.meals.length, 0)
  assert.ok(reads.total <= 5, JSON.stringify(reads.by))
  for (const id of [plain, optedOut]) assert.equal(await places.getDirectoryPlace(placeSlug(`Venue ${Number(id.slice(-5))}`, id)), null, id)
  // Lists, city pages and the sitemap all start from these two.
  assert.ok(!(await places.getPlaceIndex()).some(entry => entry.placeId === picked))
  assert.ok(!(await places.getPlaceDirectory()).some(entry => entry.placeId === picked))
  // The two links that start from the page's address: the owner's claim link, and the app's lookup of a shared link.
  const slug = placeSlug('Venue 800', picked)
  const claim = await server.load('lib/claim-link.ts').getClaimVenue(slug)
  assert.deepEqual([claim.placeId, claim.name, claim.mealCount, claim.appLink], [picked, 'Venue 800', 0, false])
  assert.equal(await server.load('lib/claim-link.ts').getClaimVenue(placeSlug('Venue 801', plain)), null)
  assert.equal(await places.getPickedPlaceId(slug), picked)
  for (const other of ['', 'venue-800', placeSlug('Venue 801', plain)]) assert.equal(await places.getPickedPlaceId(other), null, other)
  // Clearing the pick takes the page away with the next hourly run.
  set(picked, { makanPick: undefined })
  run.clock.now += HOUR
  assert.equal((await cronOf(run)()).status, 200)
  server.clock.now += 2 * 60 * 1000
  assert.equal(await places.getDirectoryPlace(placeSlug('Venue 800', picked)), null)
})

test('a missing public venue aggregate costs one scan per cron run per server, not one per render', async () => {
  const run = await seededAfterCron()
  for (const key of [...run.data.keys()]) if (key.startsWith('webAggregates/publicVenues')) run.data.delete(key)
  const slugs = (await run.load('lib/place-directory.ts').getPlaceIndex()).map(entry => entry.slug)
  const server = lane({ from: run }), render = placeRenderer(server)
  let scans = 0
  for (let i = 0; i < 20; i++) {
    server.clock.now += 6000
    const reads = await server.measure(() => render(slugs[i]))
    if ((reads.by.restaurants ?? 0) >= SIZES.restaurants) scans++
  }
  assert.equal(scans, 1)
})

test('a stopped cron keeps the stored aggregates, and venue visibility still refreshes hourly', async () => {
  const run = await seededAfterCron()
  const index = await run.load('lib/place-directory.ts').getPlaceIndex()
  const slugs = index.map(entry => entry.slug)
  run.clock.now += 6 * HOUR
  const server = lane({ from: run }), render = placeRenderer(server)
  // Over two hours without a cron: one restaurants scan per server per hour keeps hidden venues hidden.
  const first = await server.measure(() => render(slugs[5]))
  assert.ok((first.by.meals ?? 0) < 100, JSON.stringify(first.by))
  server.clock.now += 10 * 1000
  const second = await server.measure(() => render(slugs[6]))
  assert.ok((second.by.restaurants ?? 0) === 0 && !second.by.meals, JSON.stringify(second.by))
  const snapshot = await server.load('lib/eat-standings.ts').getEatStandingsSnapshot()
  assert.ok(snapshot.standings.rows.length > 0)
  assert.equal(snapshot.checkedAt, new Date(Date.UTC(2026, 11, 16, 12, 0)).toISOString())
  // A venue closed while the cron is stopped leaves the pages within the hour.
  const closing = index[7]
  run.data.set(`restaurants/${closing.placeId}`, { ...run.data.get(`restaurants/${closing.placeId}`), state: 'tombstone' })
  const places = server.load('lib/place-directory.ts')
  assert.ok(await places.getDirectoryPlace(closing.slug), 'still listed until the hourly refresh')
  server.clock.now += HOUR
  assert.equal(await places.getDirectoryPlace(closing.slug), null)
  assert.ok(!(await places.getPlaceIndex()).some(entry => entry.placeId === closing.placeId))
})

test('a venue closed just after a run, with the next run missed, leaves the pages within 71 minutes', async () => {
  const run = await seededAfterCron()
  const server = lane({ from: run }), places = server.load('lib/place-directory.ts')
  const closing = (await places.getPlaceIndex())[9]
  run.data.set(`restaurants/${closing.placeId}`, { ...run.data.get(`restaurants/${closing.placeId}`), state: 'tombstone' })
  server.clock.now += 69 * 60 * 1000
  assert.ok(await places.getDirectoryPlace(closing.slug), 'stored exclusions are trusted for 70 minutes')
  // 70 minutes after the run, plus at most the one-minute heartbeat.
  server.clock.now += 2 * 60 * 1000
  assert.equal(await places.getDirectoryPlace(closing.slug), null)
})

test('a failed heartbeat read keeps a warm server on its stored copy, and retries are spaced', async () => {
  const run = await seededAfterCron()
  const slugs = (await run.load('lib/place-directory.ts').getPlaceIndex()).map(entry => entry.slug)
  const server = lane({ from: run }), render = placeRenderer(server)
  assert.ok(await render(slugs[1]))
  server.failures.add('webAggregates/meta')
  server.clock.now += 2 * 60 * 1000
  assert.ok(await render(slugs[2]), 'a heartbeat failure does not blank the page')
  const reads = await server.measure(async () => { for (let i = 0; i < 10; i++) assert.ok(await render(slugs[3 + i])) })
  assert.ok(reads.total <= 10, `reads while the heartbeat is down: ${JSON.stringify(reads.by)}`)
})

test('a failed aggregate read with no copy costs a few documents a render and recovers on the next call', async () => {
  const run = await seededAfterCron()
  const server = lane({ from: run })
  server.failures.add('webAggregates/placeIndex')
  const places = server.load('lib/place-directory.ts')
  const reads = await server.measure(async () => { for (let i = 0; i < 20; i++) { assert.deepEqual(await places.getPlaceIndex(), []); server.clock.now += 1000 } })
  assert.ok(!reads.by.restaurants && !reads.by.meals && reads.total <= 20 * 5, JSON.stringify(reads.by))
  server.failures.clear()
  assert.ok((await places.getPlaceIndex()).length > 0)
})

test('pages see a new cron run within a minute of its heartbeat', async () => {
  const run = await seededAfterCron()
  const server = lane({ from: run })
  const index = server.load('lib/place-directory.ts')
  const before = await index.getPlaceIndex()
  const target = before[0].placeId
  run.data.set(`restaurants/${target}`, { ...run.data.get(`restaurants/${target}`), displayName: 'Renamed venue' })
  run.clock.now += 10 * 1000
  await cronOf(run)()
  run.clock.now += 30 * 1000
  assert.equal((await index.getPlaceIndex()).find(entry => entry.placeId === target).name, before[0].name, 'within the minute, the last heartbeat stands')
  run.clock.now += 21 * 1000
  assert.equal((await index.getPlaceIndex()).find(entry => entry.placeId === target).name, 'Renamed venue')
})
