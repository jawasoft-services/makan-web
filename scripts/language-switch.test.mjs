// The "EN / ID" switch (Devon approved the look, 22 Dec 2026): in the header wherever the page exists in both languages.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { lane } from './share-v2-test-lane.mjs'

const { otherLocaleHref } = lane({ env: {} }).load('components/site/routes.ts')

test('the switch opens the same page where it exists in both languages', () => {
  for (const [locale, from, to] of [['en', '/', '/id'], ['id', '/id', '/'], ['en', '/partner', '/id/partner'], ['id', '/id/places/a-b1', '/places/a-b1']]) {
    const link = otherLocaleHref(locale, from)
    assert.equal(link.href, to); assert.equal(link.samePage, true); assert.equal(link.target, locale === 'id' ? 'en' : 'id')
  }
})

test('a page with no Bahasa version never links to a page that does not exist', () => {
  for (const path of ['/blog', '/blog/a-post', '/tos']) {
    const link = otherLocaleHref('en', path)
    assert.equal(link.href, '/id', path); assert.equal(link.samePage, false, path)
  }
})

test('the header shows the switch on phones and computers, and hides it on English-only pages', () => {
  const header = readFileSync('components/site/SiteHeader.tsx', 'utf8')
  assert.match(header, /samePageOnly className="hx-lang hx-lang-wide"/)
  assert.match(header, /samePageOnly className="hx-lang hx-lang-phone"/)
  assert.match(readFileSync('components/site/LocaleLink.tsx', 'utf8'), /samePageOnly && !samePage && !review\) return null/)
})

test('the switch keeps the query and hash', () => {
  assert.match(readFileSync('components/site/LocaleLink.tsx', 'utf8'), /\$\{href\}\$\{location\.search\}\$\{location\.hash\}/)
})
