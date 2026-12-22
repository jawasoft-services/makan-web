import 'server-only'
import { getDb } from '@/lib/firebase-admin'
import { WEBSITE_FIXTURES, fixtureFullMenu } from '@/lib/website-fixtures'

/**
 * RM21300: a restaurant's full menu, photographed by a diner there or uploaded by its owner. The app's server checks,
 * blurs and publishes it (munchies-rn functions/fullMenu); the website reads the public record `fullMenus/{placeId}`.
 * Nothing shows unless `fullMenuPublic/config.on` is true, and with it off a page costs no read of a menu.
 */
export interface FullMenu {
  version: string
  /** ISO date the menu was added. */
  addedAt: string
  /** The owner's own PDF: a report about a person in it waits for the team, so the menu stays up. */
  fromPdf: boolean
  /** The file's address on Storage. Server only: a page links to /api/menu/{placeId}/{version} instead. */
  pdfUrl: string
}

const SWITCH_MS = 5 * 60 * 1000
let switchRead: { on: boolean; at: number } | null = null

export const isMenuPlaceId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,200}$/.test(value)

/** Only the published menu file of this very place, on Firebase Storage. */
function isMenuFile(url: unknown, placeId: string): url is string {
  if (typeof url !== 'string') return false
  try {
    const { protocol, host, pathname } = new URL(url)
    return protocol === 'https:' && host === 'firebasestorage.googleapis.com' && pathname.includes(`/o/fullMenus%2F${placeId}%2F`)
  } catch {
    return false
  }
}

/** The live menu, or null when there is none (never added, hidden, removed, or the switch is off). Throws when the read fails. */
export async function getFullMenu(placeId: string): Promise<FullMenu | null> {
  if (!isMenuPlaceId(placeId)) return null
  if (WEBSITE_FIXTURES) return fixtureFullMenu(placeId)
  const db = getDb()
  if (!db) return null
  if (!switchRead || Date.now() - switchRead.at > SWITCH_MS) {
    const config = await db.doc('fullMenuPublic/config').get()
    switchRead = { on: config.data()?.on === true, at: Date.now() }
  }
  if (!switchRead.on) return null
  const snap = await db.doc(`fullMenus/${placeId}`).get()
  const menu = snap.data()
  const addedAt = menu?.addedAt?.toDate?.() as Date | undefined
  if (menu?.status !== 'live' || typeof menu.version !== 'string' || !addedAt || !isMenuFile(menu.pdfUrl, placeId)) return null
  return { version: menu.version, addedAt: addedAt.toISOString(), fromPdf: menu.fromPdf === true, pdfUrl: menu.pdfUrl }
}

/** For the page: no Storage address, and a failed read shows no menu rather than no page. */
export async function getPageMenu(placeId: string): Promise<Omit<FullMenu, 'pdfUrl'> | null> {
  try {
    const menu = await getFullMenu(placeId)
    return menu && { version: menu.version, addedAt: menu.addedAt, fromPdf: menu.fromPdf }
  } catch (err) {
    console.error('full menu: read failed', err)
    return null
  }
}
