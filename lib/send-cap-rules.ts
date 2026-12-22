/** The forms that send an email and a sheet row, and the menu report, which writes a row for the team to check. */
export type SendKind = 'contact' | 'waitlist' | 'partner' | 'menuReport' | 'menuPrivacy'

/**
 * Submissions accepted per UTC day across all instances. Far above a real day's enquiries and
 * waitlist sign-ups, far below what would use up the shared Resend quota. Past the cap a form
 * answers "Too many requests." until midnight UTC. The Android waitlist has its own count, so a
 * sign-up push never uses up the day's enquiries.
 */
export const SEND_CAPS: Record<SendKind, number> = { contact: 60, waitlist: 200, partner: 30, menuReport: 30, menuPrivacy: 30 }

/**
 * Whether a failed count should refuse the send. A transaction that kept colliding (gRPC ABORTED, code 10)
 * means many sends at once: a flood, so refuse. Anything else (Firestore unreachable) lets the person through.
 */
export function refuseOnCountError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return code === 10 || code === 'aborted' || code === 'ABORTED'
}

/** The UTC day a send is counted on, as `YYYY-MM-DD`. */
export function capDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

/** The parts of a Firestore client the count needs (so tests can pass a stand-in). */
export interface CapStore {
  doc(path: string): unknown
  runTransaction<T>(fn: (tx: { get(ref: unknown): Promise<{ get(field: string): unknown }>; set(ref: unknown, data: Record<string, unknown>, options: { merge: true }): unknown }) => Promise<T>): Promise<T>
}

/** Counts one send on `websiteSendCaps/{day}` unless the day's cap is reached; false means refuse. */
export async function countSend(db: CapStore, kind: SendKind, now: Date): Promise<boolean> {
  const day = capDay(now)
  const ref = db.doc(`websiteSendCaps/${day}`)
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const sent = Number(snap.get(kind)) || 0
    if (sent >= SEND_CAPS[kind]) return false
    tx.set(ref, { [kind]: sent + 1, day }, { merge: true })
    return true
  })
}
