// Usage: node scripts/check-language-switch.mjs http://localhost:3497 [folder for screenshots]
// Opens a running build in Chrome and uses the header's "EN / ID" switch by click, touch and keyboard at phone and
// computer sizes: same page, query and hash kept, the pick remembered, nothing overlapping, hidden on English-only pages.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const site = new URL(process.argv[2] ?? 'http://localhost:3000').origin, shots = process.argv[3]
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
let failed = 0
const say = (ok, line) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`) }
const at = page => page.url().slice(site.length)
const shown = '.hx .hx-lang:visible'
const open = async (options, path) => {
  const context = await browser.newContext(options), page = await context.newPage()
  await page.goto(site + path, { waitUntil: 'load' }); await page.waitForTimeout(900)
  const no = page.locator('.cookiebar-no'); if (await no.count()) await no.click()
  return { context, page }
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, computer = { viewport: { width: 1440, height: 900 } }

async function layout(width, path) {
  const small = width <= 900
  const { context, page } = await open({ viewport: { width, height: small ? 844 : 900 }, deviceScaleFactor: small ? 3 : 2, isMobile: small, hasTouch: small, locale: path.startsWith('/id') ? 'id-ID' : 'en-GB' }, path)
  const r = await page.evaluate(() => {
    const seen = [...document.querySelectorAll('.hx > a, .hx > button, .hx > nav')].filter(e => e.checkVisibility()).map(e => { const b = e.getBoundingClientRect(); return { n: e.className, l: b.left, r: b.right, h: b.height, w: b.width } }).sort((a, b) => a.l - b.l)
    return { seen, wide: document.documentElement.scrollWidth > innerWidth, overlap: seen.some((e, i) => i && e.l < seen[i - 1].r - 0.5), lang: seen.filter(e => e.n.includes('hx-lang')), out: seen.at(-1).r > innerWidth }
  })
  say(!r.wide && !r.overlap && !r.out && r.lang.length === 1 && r.lang[0].h >= 44 && r.lang[0].w >= 44, `${width}px ${path}: one switch, ${Math.round(r.lang[0]?.w)}x${Math.round(r.lang[0]?.h)}, no overlap`)
  if (shots && [390, 1440].includes(width)) await page.screenshot({ path: `${shots}/${small ? 'phone' : 'desktop'}-${path.startsWith('/id') ? 'id' : 'en'}-${path.includes('partner') ? 'partner' : 'home'}.png` })
  await context.close()
}
async function switchLanguage(name, options, from, to, act) {
  const { context, page } = await open(options, from)
  await act(page); await page.waitForURL(url => String(url).slice(site.length) === to, { timeout: 8000 }).catch(() => {})
  const pick = (await context.cookies()).find(c => c.name === 'MAKAN_LANG')?.value, want = to.startsWith('/id') ? 'id' : 'en'
  say(at(page) === to && pick === want, `${name}: ${from} -> ${at(page)}, remembered ${pick}`)
  await page.goto(site + '/partner', { waitUntil: 'load' }); await page.waitForTimeout(300)
  say(at(page) === (want === 'id' ? '/id/partner' : '/partner'), `${name}: next visit to /partner -> ${at(page)}`)
  await context.close()
}
const keyboard = async page => {
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement?.classList.contains('hx-lang'))) return page.keyboard.press('Enter') }
}
const pages = ['/', '/id', '/partner', '/id/partner']
for (const widths of [[320, 390], [900, 901], [1440]]) await Promise.all(widths.flatMap(width => pages.map(path => layout(width, path))))
await Promise.all([
  switchLanguage('computer, click', { ...computer, locale: 'en-GB' }, '/partner?utm_source=ig#enquire', '/id/partner?utm_source=ig#enquire', p => p.click(shown)),
  switchLanguage('phone, touch', { ...phone, locale: 'id-ID' }, '/id', '/', p => p.tap(shown)),
  switchLanguage('phone, touch', { ...phone, locale: 'en-GB' }, '/places?q=nasi', '/id/places?q=nasi', p => p.tap(shown)),
  switchLanguage('computer, keyboard', { ...computer, locale: 'en-GB' }, '/press', '/id/press', keyboard),
  switchLanguage('phone width, keyboard', { ...phone, locale: 'id-ID' }, '/id/partner', '/partner', keyboard),
])
for (const path of ['/blog', '/tos']) {
  const { context, page } = await open({ ...computer, locale: 'en-GB' }, path)
  say(await page.locator('.hx .hx-lang').count() === 0, `${path}: no switch in the header`)
  say(await page.locator('.sitefoot .locale-link').getAttribute('href') === '/id', `${path}: footer link goes to the Bahasa home`)
  await context.close()
}
for (const [path, label] of [['/', 'EN / ID — Language: Bahasa Indonesia'], ['/id', 'EN / ID — Bahasa: English']]) {
  const { context, page } = await open({ ...computer, locale: path === '/id' ? 'id-ID' : 'en-GB' }, path)
  say(await page.getByRole('link', { name: label, exact: true }).first().isVisible(), `${path}: screen readers hear "${label}"`)
  if (shots && path === '/') { await page.evaluate(() => scrollTo(0, 1000)); await page.waitForTimeout(700); await page.screenshot({ path: `${shots}/desktop-dark-section.png` }); await page.goto(`${site}/press`); await page.waitForTimeout(1200); await page.screenshot({ path: `${shots}/desktop-press.png` }) }
  await context.close()
}
if (shots) { const { context, page } = await open({ ...phone, locale: 'en-GB' }, '/'); await page.tap('.hx-burger'); await page.waitForTimeout(700); await page.screenshot({ path: `${shots}/phone-menu.png` }); await context.close() }
await browser.close()
assert.equal(failed, 0, `${failed} check(s) failed`)
