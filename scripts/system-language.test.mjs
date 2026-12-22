// 22 Dec 2026: visitors with an Indonesian phone got the English page whenever the shared cache already held it, and a
// Bahasa pick was forgotten the same way. The cached page now applies the rule itself (lib/system-language.ts). These
// tests run the real inline script against a stand-in browser, and hold it to the answers next-intl gives on the server.
import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { lane } from './share-v2-test-lane.mjs'

const require = createRequire(import.meta.url)
const { match } = require('@formatjs/intl-localematcher')
const { SYSTEM_LANGUAGE_SCRIPT, BAHASA_LANGUAGES } = lane({ env: {} }).load('lib/system-language.ts')

/** Opens a cached English page at `address` and says where the visitor ends up. */
function open(address, languages, cookie = '') {
  const url = new URL(address, 'https://www.makanofficial.com')
  let went = null
  const location = { pathname: url.pathname, search: url.search, hash: url.hash, replace: to => { went = to } }
  const context = { location, document: { cookie }, navigator: { languages, language: languages[0] } }
  context.window = context
  vm.runInNewContext(SYSTEM_LANGUAGE_SCRIPT, context)
  return went
}

test('a cached English page moves an Indonesian browser to the same page in Bahasa', () => {
  assert.equal(open('/', ['id-ID', 'id']), '/id')
  assert.equal(open('/partner', ['id-ID']), '/id/partner')
  assert.equal(open('/places/warung-bu-sri-abc123', ['id']), '/id/places/warung-bu-sri-abc123')
  assert.equal(open('/partner?utm_source=ig#enquire', ['id-ID', 'id', 'en-US']), '/id/partner?utm_source=ig#enquire', 'query and hash kept')
})

test('English, French and every other browser stay on the English page', () => {
  for (const languages of [['en-GB'], ['en-ID', 'id'], ['fr-FR', 'fr'], ['zh-CN'], ['nl-NL', 'en', 'id'], []]) assert.equal(open('/', languages), null, languages.join())
})

test('an explicit pick outranks the browser language; the old cookie does not count', () => {
  assert.equal(open('/', ['id-ID'], 'MAKAN_LANG=en'), null)
  assert.equal(open('/partner', ['en-GB'], 'other=1; MAKAN_LANG=id'), '/id/partner')
  assert.equal(open('/', ['en-GB'], 'NEXT_LOCALE=id'), null)
  assert.equal(open('/', ['en-GB'], 'MAKAN_LANG=fr'), null)
  assert.equal(open('/', ['en-GB'], 'NOT_MAKAN_LANG=id'), null)
})

test('it never sends anyone to a page with no Bahasa version, and never moves off /id', () => {
  for (const path of ['/blog', '/blog/a-post', '/tos', '/unknown', '/id', '/id/partner', '/idea']) assert.equal(open(path, ['id-ID']), null, path)
})

test('the browser and the server choose the same language', () => {
  const lists = [...BAHASA_LANGUAGES, 'en', 'en-GB', 'fr', 'de', 'nl', 'zh-CN', 'ja', 'ko', 'ar', 'hi', 'es', 'ru', 'th', 'vi', 'tl', 'fil', 'tr', 'pt-BR'].map(l => [l])
  for (const first of ['id-ID', 'ms-MY', 'jv-ID', 'en-GB', 'fr-FR']) for (const second of ['id-ID', 'ms-MY', 'jv-ID', 'en-GB', 'fr-FR']) if (first !== second) lists.push([first, second], ['fr-FR', first, second])
  // navigator.languages holds "en-GB"; the header the same browser sends adds the plain "en" after it (seen in Chrome).
  const header = languages => languages.flatMap((tag, i) => {
    const base = tag.split('-')[0]
    return base !== tag && languages[i + 1]?.split('-')[0] !== base ? [tag, base] : [tag]
  })
  for (const languages of lists) assert.equal(open('/', languages) === '/id' ? 'id' : 'en', match(header(languages), ['en', 'id'], 'en'), languages.join())
})

test('every English page carries the script in its head, and Bahasa pages do not', () => {
  assert.match(readFileSync('app/[locale]/layout.tsx', 'utf8'), /locale === "en" && <head><script dangerouslySetInnerHTML=\{\{ __html: SYSTEM_LANGUAGE_SCRIPT \}\}/)
})
