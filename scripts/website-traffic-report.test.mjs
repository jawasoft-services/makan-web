import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

// Run the actual report with only a fixture log reader. No subprocess or cloud access.
const report = readFileSync(new URL('./website-traffic-report.mjs', import.meta.url), 'utf8')
  .replace("import { execFileSync } from 'node:child_process'", '')
function chatgptSection(events) {
  const lines = []
  runInNewContext(report, {
    process: { argv: [] },
    console: { log: line => lines.push(line) },
    execFileSync: () => JSON.stringify(events.map(event => ({
      timestamp: '2026-12-15T10:00:00Z', jsonPayload: { makan_web_event: { e: 'page_view', ...event } },
    }))),
  })
  const section = lines.join('\n').split('\n## ').find(s => s.startsWith('ChatGPT-referred'))
  assert.ok(section)
  return section.trim().split(/\n+/).map(line => line.trim())
}

test('ChatGPT reports a landing once for either or both signals, preserving language and page', () => {
  const rows = chatgptSection([
    { p: '/places/uli-8d3501', ref: 'chatgpt.com', utm: 'chatgpt.com' },
    { p: '/places/uli-8d3501', ref: 'chat.openai.com' },
    { p: '/id/maitre-d', ref: 'www.chatgpt.com' },
    { p: '/blog/uli-marylebone', utm: 'chatgpt.com' },
    { p: '/id/places/area/canggu', ref: 'chatgpt.com' },
    { p: '/id/places/city/london', ref: 'chatgpt.com' },
    { p: '/places', ref: 'chatgpt.com' },
    { p: '/maitre-d', ref: 'chatgpt.com' },
    { p: '/id/blog', ref: 'chatgpt.com' },
  ])
  assert.equal(rows[0], 'ChatGPT-referred page views by landing page (9 total)')
  assert.deepEqual(rows.slice(1).sort(), [
    '2  /places/uli-8d3501', '1  /id/maitre-d', '1  /blog/uli-marylebone',
    '1  /id/places/area/canggu', '1  /id/places/city/london', '1  /places', '1  /maitre-d', '1  /id/blog',
  ].sort())
})

test('the sitewide breakdown includes editorial, venue, help and legal pages in both languages', () => {
  const paths = ['/', '/id', '/story', '/id/manifesto', '/press', '/partner/bali', '/id/partner', '/support',
    '/id/contact', '/id/privacy-policy', '/tos', '/id/standings/london']
  const rows = chatgptSection(paths.map(p => ({ p, utm: 'chatgpt.com' })))
  assert.deepEqual(rows.slice(1).sort(), paths.map(path => '1  ' + path).sort())
})

test('lookalikes, other events and untagged views leave an explicit zero', () => {
  assert.deepEqual(chatgptSection([
    { p: '/places', ref: 'chatgpt.com.example' },
    { p: '/places', ref: 'notchatgpt.com' },
    { p: '/places', utm: 'chatgpt.com.example' },
    { p: '/places', e: 'element_clicked', ref: 'chatgpt.com' },
    { p: '/places' },
  ]), ['ChatGPT-referred page views by landing page (0 total)', '(none)'])
})

test('the referral breakdown groups sensitive or unknown paths without printing them', () => {
  const paths = ['/id/claim/private', '/invite/private', '/id/u/private', '/meal/private', '/places/x/private', '/custom/private', '/id/data-deletion', '/account-deletion', '/partner/private']
  assert.deepEqual(chatgptSection(paths.map(p => ({ p, ref: 'chatgpt.com' }))), [
    'ChatGPT-referred page views by landing page (9 total)', '9  Other pages',
  ])
})
