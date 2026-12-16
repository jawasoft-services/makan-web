import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/firebase-admin'
import { computeEatStandings, computePlaceDirectory, computePlaceStats, indexOf, readCronMeals } from '@/lib/aggregates/compute'
import { buildMaitredList, readMaitredPhotos, readMaitredSource } from '@/lib/aggregates/maitred'
import { writeAggregates } from '@/lib/aggregates/store'
import { readPublicVenueSnapshot } from '@/lib/public-venues'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * The one place the site scans `meals` and `restaurants` and reads the app's
 * Eat evidence totals (`eatEvidenceAggregateState`): each once per run, shared
 * by every computation. Page renders read only what this writes. Firebase Cloud Scheduler calls this
 * endpoint hourly (makan-web-aggregates, us-central1) using its existing
 * bearer credential. Missing or incorrect credentials return 401.
 * It writes to webAggregates/* only, and only the documents whose content
 * changed (lib/aggregates/store.ts); most hours write just the heartbeat.
 *
 * Locally, with no CRON_SECRET configured, a development server accepts the
 * call so the aggregates can be seeded by hand.
 */
function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  // Constant-time: `===` returns at the first differing byte, which leaks how
  // much of a guess matched. timingSafeEqual needs equal lengths.
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: Request) {
  if (WEBSITE_FIXTURES) return NextResponse.json({ error: "Cron is disabled in website fixtures." }, { status: 403 })
  if (!authorised(request)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: 'No database.' }, { status: 500 })
  const started = Date.now()
  try {
    const timed = async <T,>(name: string, work: Promise<T>): Promise<T> => {
      const t0 = Date.now()
      const out = await work
      timings[name] = Date.now() - t0
      return out
    }
    const timings: Record<string, number> = {}
    // One read each of meals and restaurants, shared by the three computations
    // and the stored public venue projections.
    const mealsWork = timed('meals', readCronMeals(db))
    const venuesWork = timed('venues', readPublicVenueSnapshot(db))
    // Maître d' venues get a page even without public meals, so the
    // directory is built after the holders are read.
    const standingsWork = timed('standings', mealsWork.then(meals => computeEatStandings(db, meals)))
    const directoryWithMaitred = async () => {
      const [source, standings, meals, venues] = await Promise.all([readMaitredSource(db), standingsWork, mealsWork, venuesWork])
      const directory = await computePlaceDirectory(db, [...new Set([...source.holders.map(holder => holder.placeId), ...standings.all.map(row => row.placeId)])], { meals, venues: venues.venues })
      const photos = await readMaitredPhotos(db, source, directory)
      return { directory, maitred: buildMaitredList(source, directory, photos) }
    }
    const [standings, { directory, maitred }, stats, publicVenues] = await Promise.all([
      standingsWork,
      timed('directory', directoryWithMaitred()),
      timed('stats', mealsWork.then(meals => computePlaceStats(db, meals))),
      venuesWork,
    ])
    const summary = await timed('write', writeAggregates(db, { standings, directory, index: indexOf(directory), stats, maitred, publicVenues }))
    const body = { ok: true, ...summary, places: directory.length, ranked: standings.rows.length, maitred: maitred.venues.length, ms: Date.now() - started, timings }
    console.log('aggregates: run', JSON.stringify(body))
    return NextResponse.json(body)
  } catch (err) {
    console.error('aggregates: run failed', err)
    const message = err instanceof Error ? err.message : 'Aggregate run failed.'
    return NextResponse.json({ ok: false, error: message, ms: Date.now() - started }, { status: 500 })
  }
}
