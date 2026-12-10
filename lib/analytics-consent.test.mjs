import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function consent(storage = new Map(), { blocked = false } = {}) {
  const exports = {}
  const localStorage = {
    getItem(key) { if (blocked) throw new Error('blocked'); return storage.has(key) ? storage.get(key) : null },
    setItem(key, value) { if (blocked) throw new Error('blocked'); storage.set(key, value) },
  }
  const code = ts.transpileModule(readFileSync('lib/analytics-consent.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(code, { exports, window: { localStorage }, JSON, Date })
  return { api: exports, storage }
}

const DAY = 24 * 60 * 60 * 1000

test('no saved answer means the banner asks', () => {
  assert.equal(consent().api.readConsent(), null)
})

test('an answer is kept for 12 months, then the banner asks again', () => {
  const run = consent(); const now = Date.UTC(2026, 11, 9)
  run.api.saveConsent('granted', now)
  assert.equal(run.api.readConsent(now + 364 * DAY), 'granted')
  assert.equal(run.api.readConsent(now + 366 * DAY), null)
  run.api.saveConsent('denied', now)
  assert.equal(run.api.readConsent(now + DAY), 'denied')
})

test('a damaged, future-dated or unknown answer is ignored', () => {
  const now = Date.UTC(2026, 11, 9)
  for (const value of ['not json', '"granted"', JSON.stringify({ choice: 'maybe', at: now }), JSON.stringify({ choice: 'granted' }), JSON.stringify({ choice: 'granted', at: now + DAY })]) {
    assert.equal(consent(new Map([['makan-analytics-consent', value]])).api.readConsent(now), null, value)
  }
})

test('blocked storage never throws', () => {
  const run = consent(new Map(), { blocked: true })
  assert.doesNotThrow(() => run.api.saveConsent('granted'))
  assert.equal(run.api.readConsent(), null)
})
