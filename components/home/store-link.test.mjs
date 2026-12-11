import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import ts from 'typescript'
import * as jsx from 'react/jsx-runtime'

// Devon, 10 Dec 2026: a store press is counted once, as store_cta_clicked, by the site's one click listener
// (lib/website-analytics.ts trackClick) from the link's data-surface; the component sends nothing itself.
test('both stores carry their surface, the Play link its campaign, and the caller action is preserved', () => {
  const clicks = []
  const exports = {}
  const code = ts.transpileModule(readFileSync('components/home/StoreLink.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  runInNewContext(code, { exports, require(id) {
    if (id === 'react/jsx-runtime') return jsx
    if (id === 'next-intl') return { useTranslations: () => key => key }
    if (id === 'next/image') return { default: 'img' }
    if (id === '@/lib/links') return { APP_STORE_URL: 'https://apps.apple.com/app/id6756131450' }
    if (id === '@/lib/store-campaign') return { playStoreUrl: surface => `https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=${surface}` }
    throw new Error(`Unexpected import: ${id}`)
  } })
  const buttons = exports.default({ location: 'table-invite', children: 'Get Makan', onStoreClick: event => clicks.push(event) }).props.children
  assert.equal(buttons[0].props.href, 'https://apps.apple.com/app/id6756131450')
  assert.equal(buttons[1].props.href, 'https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=table-invite')
  for (const button of buttons) assert.equal(button.props['data-surface'], 'table-invite')
  buttons.forEach((button, index) => button.props.onClick(index))
  assert.deepEqual(clicks, [0, 1])
})
