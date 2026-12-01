import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const exports = {}
runInNewContext(ts.transpileModule(readFileSync('lib/venue-name.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports })
const { venueName } = exports

test('the website never shows a "|" in a venue name (Devon, 1 Dec 2026)', () => {
  assert.equal(venueName('The Hart | Marylebone'), 'The Hart, Marylebone')
  assert.equal(venueName('Dishoom|Covent Garden'), 'Dishoom, Covent Garden')
  assert.equal(venueName('Roti King || Euston'), 'Roti King, Euston')
  assert.equal(venueName('Warung ｜ Canggu'), 'Warung, Canggu')
  assert.equal(venueName('| Kendal Street Kitchen |'), 'Kendal Street Kitchen')
  assert.equal(venueName('Sate, Bar | Seminyak'), 'Sate, Bar, Seminyak')
  assert.equal(venueName('Plaza Khao Gaeng'), 'Plaza Khao Gaeng')
  assert.equal(venueName(''), '')
})
