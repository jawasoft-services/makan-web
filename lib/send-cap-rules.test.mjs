import assert from 'node:assert/strict'
import test from 'node:test'

import { capDay, refuseOnCountError, SEND_CAPS } from './send-cap-rules.ts'

test('sends are counted per UTC day', () => {
  assert.equal(capDay(new Date('2026-11-30T23:59:59Z')), '2026-11-30')
  assert.equal(capDay(new Date('2026-12-01T00:00:00Z')), '2026-12-01')
})

test('both forms have a positive cap', () => {
  assert.ok(SEND_CAPS.contact > 0 && SEND_CAPS.waitlist > 0 && SEND_CAPS.partner > 0)
})

test('the shared count refuses past the day\'s cap and starts again the next day', async () => {
  const { countSend } = await import('./send-cap-rules.ts')
  const docs = new Map()
  const db = {
    doc: (path) => path,
    async runTransaction(fn) {
      return fn({
        get: async (ref) => ({ get: (field) => docs.get(ref)?.[field] }),
        set: (ref, data) => docs.set(ref, { ...docs.get(ref), ...data }),
      })
    },
  }
  const day1 = new Date('2026-11-30T10:00:00Z'), day2 = new Date('2026-12-01T00:00:01Z')
  for (let i = 0; i < SEND_CAPS.partner; i++) assert.equal(await countSend(db, 'partner', day1), true)
  assert.equal(await countSend(db, 'partner', day1), false)
  assert.equal(await countSend(db, 'contact', day1), true)          // each form has its own count
  assert.equal(await countSend(db, 'partner', day2), true)
  assert.equal(docs.get('websiteSendCaps/2026-11-30').partner, SEND_CAPS.partner)
})

test('a jammed count refuses; an outage lets the person through', () => {
  assert.equal(refuseOnCountError({ code: 10 }), true)
  assert.equal(refuseOnCountError({ code: 'ABORTED' }), true)
  assert.equal(refuseOnCountError({ code: 14 }), false)          // UNAVAILABLE
  assert.equal(refuseOnCountError(new Error('network')), false)
  assert.equal(refuseOnCountError(null), false)
})
