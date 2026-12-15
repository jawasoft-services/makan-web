import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import ts from 'typescript'
import * as jsx from 'react/jsx-runtime'

const APPLE = 'https://apps.apple.com/app/id6756131450'
const play = surface => `https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=${surface}`

function load(phoneStore) {
  const exports = {}
  const code = ts.transpileModule(readFileSync('components/home/StoreLink.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  runInNewContext(code, { exports, require(id) {
    if (id === 'react/jsx-runtime') return jsx
    if (id === 'next-intl') return { useTranslations: () => key => key }
    if (id === 'next/image') return { default: 'img' }
    if (id === '@/lib/links') return { APP_STORE_URL: APPLE }
    if (id === '@/lib/store-campaign') return { playStoreUrl: play }
    if (id === '@/lib/phone-store') return { usePhoneStoreUrl: phoneStore }
    throw new Error(`Unexpected import: ${id}`)
  } })
  return exports.default
}

// Devon, 10 Dec 2026: a store press is counted once, as store_cta_clicked, by the site's one click listener
// (lib/website-analytics.ts trackClick) from the link's data-surface; the component sends nothing itself.
// Devon, 15 Dec 2026: both official badges show, App Store first, after the page's own words.
test('both stores carry their surface, the Play link its campaign, and the caller action is preserved', () => {
  const clicks = []
  const StoreLink = load(() => APPLE)
  const [words, pair] = StoreLink({ location: 'table-invite', children: 'Get Makan', onStoreClick: event => clicks.push(event) }).props.children
  const [apple, google] = pair.props.children
  assert.equal(words.props.href, APPLE)
  assert.equal(words.props.children, 'Get Makan')
  assert.equal(apple.props.href, APPLE)
  assert.equal(apple.props.children.props.alt, 'downloadAppStore')
  assert.equal(google.props.href, play('table-invite'))
  assert.equal(google.props.children.props.alt, 'downloadGooglePlay')
  for (const link of [words, apple, google]) assert.equal(link.props['data-surface'], 'table-invite')
  ;[words, apple, google].forEach((link, index) => link.props.onClick(index))
  assert.deepEqual(clicks, [0, 1, 2])
})

test('the words open the phone\'s own store, and without words only the two badges show', () => {
  const StoreLink = load(surface => play(surface))
  const [words] = StoreLink({ location: 'meal', children: 'Get Makan' }).props.children
  assert.equal(words.props.href, play('meal'))
  const [none, pair] = StoreLink({ location: 'review' }).props.children
  const [apple, google] = pair.props.children
  assert.equal(none, null)
  assert.equal(apple.props.href, APPLE)
  assert.equal(google.props.href, play('review'))
})
