import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import ts from 'typescript'
import * as jsx from 'react/jsx-runtime'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createTranslator } from 'next-intl'

// Run the actual authored lookup; only its local fixture flag is substituted.
const menuPrices = {}
runInNewContext(ts.transpileModule(readFileSync('lib/verified-menu-price.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: menuPrices, require(id) {
  if (id === 'server-only') return {}
  if (id === './website-fixtures') return { WEBSITE_FIXTURES: false, FIXTURE_SLUG: 'kendal-street-kitchen-f10001' }
  throw new Error(`Unexpected import: ${id}`)
} })

// The real resize-URL and local-photo helpers, so the cards render the photo address the site serves.
const real = file => { const exports = {}; runInNewContext(ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, URL, URLSearchParams }); return exports }
const localPhoto = real('lib/local-photo.ts')

function load(file, locale, directory = { status: 'ready', venues: [] }) {
  const messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
  const exports = {}
  const translate = value => createTranslator({ locale, messages, namespace: typeof value === 'string' ? value : value.namespace, onError(error) { throw error } })
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  runInNewContext(code, { exports, require(id) {
    if (id === 'react/jsx-runtime') return jsx
    if (id === 'next-intl/server') return { getTranslations: async value => translate(value), getLocale: async () => locale }
    if (id === 'next/image') return { default: (props) => { const attrs = { ...props }; delete attrs.fill; delete attrs.sizes; return createElement('img', attrs) } }
    if (id === 'next/link') return { default: 'a' }
    if (id === '@/components/motion/Reveal') return { default: ({ children, ...props }) => createElement('div', props, children) }
    if (id === '@/components/home/StoreLink') return { default: ({ children }) => createElement('a', { href: '/app' }, children) }
    if (id === '@/components/standings/public-pages.module.css') return { default: {} }
    if (id === '@/i18n/paths') return { localizePath: (_, path) => `${locale === 'id' ? '/id' : ''}${path}` }
    if (id === '@/lib/maitred') return { getMaitredDirectory: async () => directory }
    if (id === '@/lib/links') return { APP_STORE_URL: '/app' }
    if (id === '@/lib/store-campaign') return { playStoreUrl: () => '/app', appStoreUrl: () => '/app' }
    if (id === '@/lib/site-metadata') return { SITE_URL: 'https://www.makanofficial.com' }
    if (id === '@/lib/safe-json-ld') return real('lib/safe-json-ld.ts')
    if (id === '@/lib/emphasis') return { emphText: s => s }
    if (id === './MaitredCards') return { AnswerCard: props => createElement('span', null, JSON.stringify(props)) }
    if (id === './SimpleHome.module.css' || id === './SimpleMaitred.module.css') return { default: {} }
    if (id === '@/lib/place-photo') return { getPlacePhoto: async () => null }
    if (id === '@/lib/verified-menu-price') return menuPrices
    if (id === '@/lib/local-photo') return localPhoto
    throw new Error(`Unexpected import: ${id}`)
  } })
  return exports.default
}
const venue = { placeId: 'public-venue', slug: 'public-venue', name: 'Venue', where: null, holderName: 'Alex', holderPhoto: null, photo: null,
  notes: { always: 'Sambal goreng', another: '', why: '', tip: '' } }

function assertSiblingLinks(html) {
  let depth = 0
  for (const [tag] of html.matchAll(/<\/?a\b[^>]*>/g)) {
    if (tag.startsWith('</')) depth--
    else { assert.equal(depth, 0, 'Links must not be nested'); depth++ }
    assert.ok(depth >= 0)
  }
  assert.equal(depth, 0)
}

for (const locale of ['en', 'id']) {
  test(`${locale}: search data links only published orders and excludes holder details without changing the visible cards`, async () => {
    const prefix = locale === 'id' ? '/id' : ''
    const privateFields = { holderName: 'PRIVATE NAME', holderPhoto: '/PRIVATE.jpg' }
    const pick = { ...venue, ...privateFields, where: { city: 'London', country: 'UK' }, notes: { always: 'Sambal </script> & rice'} }
    const blank = { ...venue, ...privateFields, placeId: 'blank', slug: 'blank', notes: {always: '  '} }
    const render = async (status, venues) => renderToStaticMarkup(await load('components/home/SimpleMaitred.tsx', locale, { status, venues })({ locale }))
    const html = await render('ready', [pick, blank])
    assert.match(html, /PRIVATE NAME/)
    assert.doesNotMatch(html, /Sambal <\/script>/)
    assert.match(html, locale === 'id' ? /Pelanggan tetap/ : /A regular/)
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
    assert.equal(schema.inLanguage, locale)
    assert.equal(schema.hasPart.length, 3)
    assert.doesNotMatch(JSON.stringify(schema), /PRIVATE/)
    assert.equal(schema.mainEntity.numberOfItems, 1)
    const answer = schema.mainEntity.itemListElement[0].item
    const path = prefix + '/places/public-venue#what-to-order'
    assert.equal(answer.url, 'https://www.makanofficial.com' + path)
    assert.equal(answer.about['@id'], 'https://www.makanofficial.com/places/public-venue#restaurant')
    assert(answer.text.includes('Venue, London, UK') && answer.text.includes(pick.notes.always))
    assert(html.includes(`href="${prefix}/places/public-venue"`))
    assert(!html.includes(`href="${path}"`))
    assert(html.includes(`href="${prefix}/places/blank"`))
    for (const status of ['disabled', 'unavailable', 'ready']) {
      assert.doesNotMatch(await render(status, []), /itemListElement|#what-to-order|PRIVATE/)
    }
    assert.doesNotMatch(await render('ready', [blank]), /itemListElement|#what-to-order/)
  })

  test(`${locale}: place surface requires explicit vacancy and keeps unavailability silent`, async () => {
    const component = load('components/PlaceMaitred.tsx', locale)
    const render = async state => renderToStaticMarkup(await component({ locale, placeName: 'Venue', state, faqHref: '/maitre-d#how-it-is-earned' }))
    assert.equal(await render({ status: 'unavailable' }), '')
    const vacant = await render({ status: 'vacant' })
    assert.match(vacant, locale === 'en' ? /title at Venue is open/ : /di Venue belum terisi/)
    for (const status of ['unresolved', 'disabled']) {
      const output = await render({ status })
      assert.ok(output.length)
      assert.doesNotMatch(output, /title at Venue is open|di Venue belum terisi|Get treated|the seat is yours/)
    }
    const held = await render({ status: 'held', venue })
    assert.match(held, /Sambal goreng/)
    assert.match(held, /Alex/)
    assert.match(held, /href="\/maitre-d#how-it-is-earned"/)
    assert.doesNotMatch(await render({ status: 'held', venue: { ...venue, notes: { ...venue.notes, always: '' } } }), /Sambal goreng/)
  })
  test(`${locale}: directory retains the full collection, authored words and truthful empty states`, async () => {
    const second = { ...venue, placeId: 'second', slug: 'second', name: 'Second venue', holderName: 'Budi', notes: { ...venue.notes, always: '' } }
    const component = load('components/home/MaitredShowcase.tsx', locale, { status: 'ready', venues: [venue, second] })
    const html = renderToStaticMarkup(await component({ dedicated: true }))
    assert.match(html, /Sambal goreng/)
    assert.match(html, /Alex/)
    assert.match(html, /Budi/)
    assert.ok(html.includes(`href="${locale === 'id' ? '/id' : ''}/places/public-venue"`))
    assert.ok(html.includes(`href="${locale === 'id' ? '/id' : ''}/places/second"`))
    for (const status of ['ready', 'unavailable', 'disabled']) {
      const empty = load('components/home/MaitredShowcase.tsx', locale, { status, venues: [] })
      const output = renderToStaticMarkup(await empty({ dedicated: true }))
      assert.ok(output.length)
      assert.doesNotMatch(output, /Alex|Sambal goreng|Nobody runs|seat is yours/)
      assert.equal(await empty({}), null)
    }
  })
  test(`${locale}: verified order links its published price separately from the venue`, async () => {
    const kendal = { ...venue, slug: 'kendal-street-kitchen-f7d46b', name: 'Kendal Street Kitchen', notes: { ...venue.notes, always: 'Harissa prawns' } }
    const showcase = load('components/home/MaitredShowcase.tsx', locale, { status: 'ready', venues: [kendal] })
    const place = load('components/PlaceMaitred.tsx', locale)
    const html = renderToStaticMarkup(await showcase({ dedicated: true }))
    const panel = renderToStaticMarkup(await place({ locale, placeName: kendal.name, state: { status: 'held', venue: kendal }, faqHref: '/maitre-d#how-it-is-earned' }))
    for (const output of [html, panel]) {
      assert.match(output, /Harissa prawns/)
      assert.match(output, new RegExp(`<a[^>]*href="https://kendalstreetkitchen.com/main-menu/"[^>]*>£10 ${locale === 'en' ? 'on menu' : 'di menu'}</a>`))
      assertSiblingLinks(output)
    }
    assert.ok(html.includes(`href="${locale === 'id' ? '/id' : ''}/places/${kendal.slug}"`))
  })
  test(`${locale}: another venue, different dish and unpublished order never acquire a menu price`, async () => {
    const place = load('components/PlaceMaitred.tsx', locale)
    const variants = [
      { ...venue, notes: { ...venue.notes, always: 'Harissa prawns' } },
      { ...venue, slug: 'kendal-street-kitchen-f7d46b' },
      { ...venue, slug: 'kendal-street-kitchen-f7d46b', notes: { ...venue.notes, always: '' } },
    ]
    for (const candidate of variants) {
      const showcase = load('components/home/MaitredShowcase.tsx', locale, { status: 'ready', venues: [candidate] })
      const html = renderToStaticMarkup(await showcase({ dedicated: true }))
      const panel = renderToStaticMarkup(await place({ locale, placeName: candidate.name, state: { status: 'held', venue: candidate }, faqHref: '/maitre-d#how-it-is-earned' }))
      for (const output of [html, panel]) assert.doesNotMatch(output, /kendalstreetkitchen.com\/main-menu|£10/)
    }
  })
}
