import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { getDb } from '@/lib/firebase-admin'
import { isStaleRun, perRun } from '@/lib/aggregates/live'
import { readPublicVenuesAggregate } from '@/lib/aggregates/store'
import { venueName } from '@/lib/venue-name'
import { excludesPublicVenue } from '@/lib/public-venue-filter'
import { readMakanPick, type MakanPick } from '@/lib/makan-pick'

export interface PublicVenue {
  placeId: string
  name: string
  publicMealCount: number
  lat: number | null
  lng: number | null
  /** The Makan team's dish, from the same document (no extra read); absent when there is none. */
  makanPick?: MakanPick
}

/** The app's public restaurant projections, including zero-meal venues with standings. */
export { excludesPublicVenue }

export interface PublicVenueSnapshot { venues: PublicVenue[]; excludedIds: string[] }
/**
 * The full `restaurants` scan (849 documents on 16 Dec 2026). Only the hourly aggregate cron runs it
 * (app/api/cron/aggregates), which stores the result as webAggregates/publicVenues. A page never does,
 * except once per cron run per server while that aggregate is missing or unreadable, and once an hour per
 * server while the cron is stopped.
 */
export async function readPublicVenueSnapshot(db: Firestore): Promise<PublicVenueSnapshot> {
  const snap = await db.collection('restaurants')
    .select('displayName', 'locationName', 'publicMealCount', 'state', 'isTestVenue', 'canonicalPlaceId', 'replacedByCanonicalPlaceId', 'latitude', 'longitude', 'makanPick', 'dishNamesPolicy', 'maitredStatus.hasHolder').get()
  const excludedIds: string[] = []
  const venues = snap.docs.flatMap(doc => {
    const v = doc.data()
    const name = venueName(typeof v.displayName === 'string' && v.displayName.trim() ? v.displayName
      : typeof v.locationName === 'string' ? v.locationName : '')
    if (excludesPublicVenue(v, doc.id)) { excludedIds.push(doc.id); return [] }
    if (!name || !Number.isSafeInteger(v.publicMealCount) || v.publicMealCount < 0) return []
    const makanPick = readMakanPick(v)
    return [{ placeId: doc.id, name, ...(makanPick ? { makanPick } : {}), publicMealCount: v.publicMealCount,
      lat: typeof v.latitude === 'number' && Number.isFinite(v.latitude) && Math.abs(v.latitude) <= 90 ? v.latitude : null,
      lng: typeof v.longitude === 'number' && Number.isFinite(v.longitude) && Math.abs(v.longitude) <= 180 ? v.longitude : null }]
  })
  return { venues, excludedIds }
}

export async function readPublicVenues(db: Firestore): Promise<PublicVenue[]> {
  return (await readPublicVenueSnapshot(db)).venues
}

const HOUR_MS = 60 * 60 * 1000

/**
 * The stored projections, read once per cron run per server (lib/aggregates/live.ts). They also carry the
 * venues to hide (test, closed or replaced), which must not wait on a stopped cron: once the heartbeat is
 * over two hours old, each server rescans `restaurants` once an hour instead, as the old hourly cache did.
 */
function getPublicVenueSnapshot(): Promise<PublicVenueSnapshot> {
  const db = getDb()
  if (!db) return Promise.reject(new Error('Public restaurant database unavailable.'))
  const stored = async () => {
    try {
      const value = await readPublicVenuesAggregate(db)
      if (value) return value
      console.warn('public-venues: aggregate missing; one live scan for this cron run.')
    } catch (error) {
      console.error('public-venues: aggregate unreadable; one live scan for this cron run.', error instanceof Error ? error.message : error)
    }
    return readPublicVenueSnapshot(db)
  }
  return perRun(db, 'publicVenues', async run => {
    if (!isStaleRun(run)) return stored()
    console.warn('public-venues: cron stopped; hourly live scan for venue visibility.')
    return readPublicVenueSnapshot(db)
  }, run => isStaleRun(run) ? `stale-${Math.floor(Date.now() / HOUR_MS)}` : String(run))
}

export async function getPublicVenues(): Promise<PublicVenue[]> {
  return (await getPublicVenueSnapshot()).venues
}
export async function getExcludedPublicVenueIds(): Promise<string[]> {
  return (await getPublicVenueSnapshot()).excludedIds
}
