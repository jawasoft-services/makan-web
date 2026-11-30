import 'server-only'
import { getDb } from '@/lib/firebase-admin'
import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { capDay, countSend, refuseOnCountError, type CapStore, type SendKind } from './send-cap-rules'

/**
 * A daily cap on the forms' sends, shared by every website instance (security audit, 30 Nov 2026).
 * Each contact or partner submission sends one Resend email, on the key the app's Cloud Functions
 * also use, and adds one row to the leads sheet. The per-address limit (lib/rate-limit.ts) stops one
 * visitor; this stops a script that poses as many. One transaction per accepted submission on
 * `websiteSendCaps/{UTC day}`. Once an instance has seen the cap reached it answers from memory
 * for the rest of that day, so a flood past the cap costs no Firestore reads.
 */
const full = new Map<SendKind, string>()

export async function withinDailySendCap(kind: SendKind, now = new Date()): Promise<boolean> {
  if (WEBSITE_FIXTURES) return true
  const day = capDay(now)
  if (full.get(kind) === day) return false
  try {
    const db = getDb()
    // No Firestore here means no shared count: the per-address limit still applies.
    if (!db) return true
    const ok = await countSend(db as unknown as CapStore, kind, now)
    if (!ok) full.set(kind, day)
    return ok
  } catch (err) {
    // Colliding counts mean a flood: refuse. Otherwise the count is unavailable and the person gets through:
    // the cap protects quota, it must not lose a real enquiry to an outage.
    if (refuseOnCountError(err)) return false
    console.error('send cap: count unavailable', err)
    return true
  }
}
