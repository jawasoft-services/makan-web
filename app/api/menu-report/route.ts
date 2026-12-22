import { NextResponse } from 'next/server'
import { ALLOWED_ORIGINS, isAllowedOrigin, isBotByHoneypot, parseSafeJson } from '@/lib/api-validation'
import { getDb } from '@/lib/firebase-admin'
import { getFullMenu, isMenuPlaceId } from '@/lib/full-menu'
import { clientAddress, rateLimited } from '@/lib/rate-limit'
import { withinDailySendCap } from '@/lib/send-cap'
import { turnstilePassed } from '@/lib/turnstile'
import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'

/**
 * RM21300: "Report menu" on a restaurant page. Writes one row where the app's own reports go, so the team sees both in one
 * queue; the app's server hides the menu at once when the reason is a person in it (not the owner's own PDF). Nothing about the visitor is kept.
 */
const REASONS = ['person_visible', 'wrong_or_old', 'other']
const ALREADY_EXISTS = 6
const LIMIT = { burst: 3, perMinute: 1 }

interface Body { placeId?: unknown; version?: unknown; reason?: unknown; turnstileToken?: unknown; website?: string }
const answer = (status: number) => NextResponse.json({ success: status === 200 }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  try {
    if (!isAllowedOrigin(request, ALLOWED_ORIGINS)) return answer(403)
    if (rateLimited(request, 'menu-report', LIMIT)) return answer(429)
    const body = await parseSafeJson<Body>(request)
    if (!body) return answer(400)
    if (isBotByHoneypot(body)) return answer(200)
    const { placeId, version, reason } = body
    if (!isMenuPlaceId(placeId) || typeof version !== 'string' || typeof reason !== 'string' || !REASONS.includes(reason)) return answer(400)
    if (!(await turnstilePassed(body.turnstileToken, clientAddress(request)))) return answer(400)
    // Already hidden, removed or replaced since the page was made: what was reported is gone.
    if ((await getFullMenu(placeId))?.version !== version) return answer(200)
    const db = WEBSITE_FIXTURES ? null : getDb()
    if (!db && !WEBSITE_FIXTURES) return answer(503)
    // One open row a day for a menu and reason: the team needs one, and repeats would use up the day's count. Once the team
    // has closed it, the next report is a new row.
    const id = `web_${placeId}_${version}_${reason}_${new Date().toISOString().slice(0, 10)}`
    let row = db?.doc(`reports/${id}`)
    const first = await row?.get()
    if (first?.exists) {
      if (first.get('status') !== 'resolved') return answer(200)
      row = db?.doc(`reports/${id}_${first.updateTime?.toMillis()}`)
      if ((await row?.get())?.exists) return answer(200)
    }
    // A person in it has its own count, so other reports never use it up. The count also bounds how many menus a script
    // could hide in a day; the team restores one with a single step, and a restored menu is not hidden by a report again.
    if (!(await withinDailySendCap(reason === 'person_visible' ? 'menuPrivacy' : 'menuReport'))) return answer(429)
    // The shape the app's createReport writes. No account is behind it: 'website' is not a user id.
    await row?.create({
      reporterUid: 'website', targetType: 'menu', targetId: `${placeId}_${version}`, reason, note: '', username: '', status: 'pending', createdAt: new Date(),
    }).catch((err: { code?: number }) => {
      // Two at once: the other one is filed.
      if (err.code !== ALREADY_EXISTS) throw err
    })
    return answer(200)
  } catch (err) {
    console.error('menu report failed', err)
    return answer(500)
  }
}
