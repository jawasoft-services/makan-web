// Usage: node scripts/check-shared-cache-language.mjs http://localhost:3497
// Puts a stand-in for the hosting CDN (one copy per address, as Cloud CDN keys it) in front of a running build, lets an
// English visitor fill it, then opens the same pages in Chrome set to other languages. --without-fix removes the inline
// script from the cached pages, which brings back the fault found on 22 Dec 2026.
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { chromium } from 'playwright'
net.setDefaultAutoSelectFamilyAttemptTimeout(10000)   // a busy computer can take longer than Node's 250 ms to connect to localhost
const origin = new URL(process.argv[2] ?? 'http://localhost:3000')
const withoutFix = process.argv.includes('--without-fix')
const cache = new Map()
const CACHEABLE_VARY = /^(accept|accept-encoding|rsc|next-router-[a-z-]+|next-url|)$/i
const cdn = http.createServer(async (req, res) => {
  const key = `${req.url} ${req.headers.rsc ?? ''} ${req.headers['next-router-prefetch'] ?? ''} ${req.headers['next-router-segment-prefetch'] ?? ''}`
  let hit = cache.get(key), status = 'hit'
  if (!hit) {
    status = 'miss'
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'connection', 'accept-encoding'].includes(k)))
    const r = await fetch(new URL(req.url, origin), { redirect: 'manual', headers })
    let body = Buffer.from(await r.arrayBuffer())
    if (withoutFix && (r.headers.get('content-type') ?? '').includes('text/html')) body = Buffer.from(body.toString().replace(/<script>\(function\(\)\{\s*var routes=[\s\S]*?<\/script>/, ''))
    hit = { status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k))), body }
    if (hit.headers.location) hit.headers.location = hit.headers.location.replace(origin.origin, `http://${req.headers.host}`)
    if (/s-maxage=[1-9]/.test(r.headers.get('cache-control') ?? '') && (r.headers.get('vary') ?? '').split(',').every(v => CACHEABLE_VARY.test(v.trim()))) cache.set(key, hit)
  }
  res.writeHead(hit.status, { ...hit.headers, 'x-cdn': status }); res.end(hit.body)
})
await new Promise(done => cdn.listen(0, 'localhost', done))
const site = `http://localhost:${cdn.address().port}`
const browser = await chromium.launch({ channel: 'chrome' })
let failed = 0
async function visit(path, locale, pick, want) {
  const context = await browser.newContext({ locale })
  if (pick) await context.addCookies([{ name: 'MAKAN_LANG', value: pick, url: site }])
  const page = await context.newPage()
  const first = await page.goto(site + path, { waitUntil: 'commit' })
  await page.waitForLoadState('load'); await page.waitForTimeout(150)
  let root = first.request(); while (root.redirectedFrom()) root = root.redirectedFrom()
  const at = page.url().slice(site.length), lang = await page.evaluate(() => document.documentElement.lang)
  const ok = at === want && lang === (want === '/id' || want.startsWith('/id/') || want.startsWith('/id?') ? 'id' : 'en')
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path} [${locale}${pick ? `; picked ${pick}` : ''}] cache ${(await root.response())?.headers()['x-cdn'] ?? first.headers()['x-cdn']} -> ${at} lang=${lang}`)
  await context.close()
}
for (const path of ['/', '/partner', '/places', '/partner?utm_source=ig#enquire']) await visit(path, 'en-GB', null, path)
await Promise.all([
  ['/', 'id-ID', null, '/id'], ['/partner', 'id-ID', null, '/id/partner'], ['/places', 'id-ID', null, '/id/places'],
  ['/partner?utm_source=ig#enquire', 'id-ID', null, '/id/partner?utm_source=ig#enquire'],
  ['/', 'en-GB', 'id', '/id'], ['/partner', 'en-GB', 'id', '/id/partner'],
  ['/', 'id-ID', 'en', '/'], ['/partner', 'id-ID', 'en', '/partner'],
  ['/', 'fr-FR', null, '/'], ['/id', 'en-GB', null, '/id'], ['/id', 'fr-FR', null, '/id'],
  ['/tos', 'id-ID', null, '/tos'], ['/blog', 'id-ID', null, '/blog'],
].map(args => visit(...args)))
// From an English-only page to one with a Bahasa version, without a page load.
const context = await browser.newContext({ locale: 'id-ID', viewport: { width: 1440, height: 900 } }), page = await context.newPage()
await page.goto(`${site}/tos`, { waitUntil: 'load' }); await page.waitForTimeout(800)
await page.click('.hx-nav a[href="/partner"]'); await page.waitForURL(/partner/); await page.waitForTimeout(1200)
const landed = page.url().slice(site.length); if (landed !== '/id/partner') failed++
console.log(`${landed === '/id/partner' ? 'ok  ' : 'FAIL'} /tos then the For restaurants link [id-ID] -> ${landed}`)
await browser.close(); cdn.close(); cdn.closeAllConnections()
assert.equal(failed, 0, `${failed} case(s) failed`)
