import assert from 'node:assert/strict'
import test from 'node:test'
import { readMakanPick, shownMakanPick } from './makan-pick.ts'

test('reads the pick and its pork mark; malformed, test and opted-out venues have none', () => {
  assert.deepEqual(readMakanPick({ makanPick: { name: ' Roast pork ', pork: true } }), { name: 'Roast pork', pork: true })
  assert.deepEqual(readMakanPick({ makanPick: { name: 'Foie Gras Roll', pork: 'yes' } }), { name: 'Foie Gras Roll' })
  for (const makanPick of [undefined, null, 'Roast pork', {}, { name: ' ' }, { name: 'a'.repeat(141) }]) assert.equal(readMakanPick({ makanPick }), null)
  assert.equal(readMakanPick({ makanPick: { name: 'Roast pork' }, isTestVenue: true }), null)
  assert.equal(readMakanPick({ makanPick: { name: 'Roast pork' }, dishNamesPolicy: 'venue_opt_out' }), null)
  assert.equal(readMakanPick({ makanPick: { name: 'Roast pork' }, maitredStatus: { hasHolder: true } }), null)
})

test('never shows beside a Maître d’ or when the list could not be read; shows where nobody has a standing yet', () => {
  const pick = { name: 'Roast pork' }
  assert.equal(shownMakanPick(pick, 'held', true), null)
  assert.equal(shownMakanPick(pick, 'unavailable', false), null)
  for (const status of ['vacant', 'unresolved', 'disabled', 'unavailable']) assert.equal(shownMakanPick(pick, status, true), pick)
  assert.equal(shownMakanPick(undefined, 'vacant', true), null)
})
