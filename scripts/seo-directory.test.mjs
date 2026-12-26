import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { createTranslator } from 'next-intl'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(path, dependencies, globals = {}) {
  const exports = {}
  vm.runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, URL, ...globals, require(name) {
      if (name in dependencies) return dependencies[name]
      if (name === 'react/jsx-runtime') return require(name)
      if (name.startsWith('@/components/') || name === 'next/image') return { default: () => null }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  return exports
}
const metadata = load('lib/site-metadata.ts', {})
const cityPagesLib = load('lib/city-pages.ts', { '@/lib/slug': load('lib/slug.ts', { 'node:crypto': require('node:crypto') }) }, { Intl })
const places = [
  { placeId: 'photos', slug: 'cafe-photos', name: 'Café', city: 'London', indexable: true, meals: 2, privateSentinel: 'DO NOT SERIALIZE' },
  { placeId: 'votes', slug: 'meal-votes', name: 'Meal', city: 'Jakarta', indexable: false, meals: 1 },
  { placeId: 'thin', slug: 'thin', name: 'Thin', city: null, indexable: false, meals: 1 },
]
const standings = { all: [{ placeId: 'votes', matchups: 1 }, { placeId: 'thin', matchups: 0 }], cities: [] }
function searchReader(venues = [], reviewSlug) {
  return load('lib/searchable-places.ts', {
    'server-only': {},
    '@/lib/website-fixtures': { WEBSITE_FIXTURES: false },
    '@/lib/firebase-admin': { getDb: () => ({}) },
    '@/lib/aggregates/maitred': { getVerifiedMaitredSource: async () => {
      if (venues === null) throw Error('unavailable')
      return { status: 'ready', holders: venues }
    } },
    '@/lib/restaurant-search': load('lib/restaurant-search.ts', {
      '@/lib/reviews': { getReviewForPlace: slug => slug === reviewSlug ? { orderSummary: 'First-hand order' } : undefined },
    }),
  })
}
const readers = { '@/lib/searchable-places': searchReader(), '@/lib/place-directory': { getPlaceIndex: async () => places }, '@/lib/eat-standings': { getEatStandings: async () => standings }, '@/lib/city-pages': cityPagesLib,
  '@/lib/area-directory': { getAreaPages: async () => [] },
  '@/lib/home-preview': { HOME_PREVIEW: false },
  '@/i18n/paths': { localizePath: (lang, path) => `${lang === 'id' ? '/id' : ''}${path}` }, 'next/link': { default: 'a' } }
const reviews = [{ slug: 'old', dateModified: '2026-06-16' }, { slug: 'new', dateModified: '2026-11-09' }]
class SourceDate extends Date { constructor(...args) { assert(args.length, 'Sitemap must not manufacture a current update date'); super(...args) } }
const sitemap = load('app/sitemap.ts', { ...readers, '@/lib/reviews': { getAllReviews: () => reviews } }, { Date: SourceDate }).default

for (const locale of ['en', 'id']) test(`${locale}: directory keeps its original subset when a published order adds a sitemap URL`, async () => {
  const messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
  const withPick = { ...readers, '@/lib/searchable-places': searchReader([{ placeId: 'thin', notes: { always: 'Rice' } }]) }
  const route = load('app/[locale]/places/page.tsx', { ...withPick,
    '@/lib/site-metadata': metadata,
    '@/components/places/RestaurantDirectory': { default: 'directory' },
    'next-intl/server': { setRequestLocale() {}, getTranslations: async () => createTranslator({ locale, messages, namespace: 'PlaceDirectory', onError(error) { throw error } }) },
  })
  const result = await route.generateMetadata({ params: Promise.resolve({ locale }) })
  assert.equal(result.alternates.canonical, `https://www.makanofficial.com${locale === 'id' ? '/id' : ''}/places`)
  assert.equal(result.alternates.languages.en, 'https://www.makanofficial.com/places')
  assert.equal(result.alternates.languages.id, 'https://www.makanofficial.com/id/places')
  const tree = await route.default({ params: Promise.resolve({ locale }) })
  function find(node) {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.map(find).find(Boolean)
    if (node.type === 'directory') return node
    return find(node.props?.children)
  }
  const directory = find(tree)
  assert.deepEqual(Array.from(directory.props.entries, row => row.placeId).sort(), ['photos', 'votes'])
  assert(directory.props.entries.every(entry => Object.keys(entry).sort().join(',') === 'city,name,placeId,slug'))
  const map = load('app/sitemap.ts', { ...withPick, '@/lib/reviews': { getAllReviews: () => reviews } }, { Date: SourceDate }).default
  const links = new Set((await map()).map(entry => entry.url))
  assert(links.has(`https://www.makanofficial.com${locale === 'id' ? '/id' : ''}/places/thin`))
  for (const entry of directory.props.entries) assert(links.has(`https://www.makanofficial.com${locale === 'id' ? '/id' : ''}/places/${entry.slug}`))
  assert.doesNotMatch(renderToStaticMarkup(tree), /DO NOT SERIALIZE/)
})

test('published picks and reviews admit only current public venue URLs in both locales', async () => {
  const pick = { placeId: 'thin', slug: 'previous-name', holderName: 'PRIVATE', notes: { always: 'Sate lilit' } }
  const absent = { ...pick, placeId: 'removed', slug: 'removed' }
  const map = async (venues, reviewSlug) => {
    const render = load('app/sitemap.ts', { ...readers, '@/lib/reviews': { getAllReviews: () => reviews },
      '@/lib/searchable-places': searchReader(venues, reviewSlug) }, { Date: SourceDate }).default
    const entries = await render()
    assert.doesNotMatch(JSON.stringify(entries), /previous-name|removed|PRIVATE|Sate lilit/)
    return Array.from(entries.filter(e => e.url.endsWith('/places/thin')), e => new URL(e.url).pathname)
  }
  const expected = ['/places/thin', '/id/places/thin']
  assert.deepEqual(await map([absent, pick]), expected)
  assert.deepEqual(await map([], 'thin'), expected)
  assert.deepEqual(await map([{ ...pick, notes: { always: ' ' } }]), [])
  assert.deepEqual(await map([]), [])
  assert.deepEqual(await map(null), [])
  assert.deepEqual(await map(null, 'thin'), expected)
})

test('sitemap keeps verified article dates, takes the latest modified article for the blog, and never reads the current clock', async () => {
  const result = await sitemap()
  assert.equal(result.find(entry => entry.url.endsWith('/blog')).lastModified.toISOString(), '2026-11-09T00:00:00.000Z')
  assert.equal(result.find(entry => entry.url.endsWith('/blog/old')).lastModified.toISOString(), '2026-06-16T00:00:00.000Z')
  for (const entry of result.filter(entry => !entry.url.includes('/blog'))) assert.equal(entry.lastModified, undefined)
  assert(result.some(entry => entry.url === 'https://www.makanofficial.com/places'))
  assert(result.some(entry => entry.url === 'https://www.makanofficial.com/id/places'))
})

test('structured data and the machine-readable index reuse the accepted homepage description', async () => {
  const english = JSON.parse(readFileSync('messages/en.json', 'utf8'))
  const indonesian = JSON.parse(readFileSync('messages/id.json', 'utf8'))
  const links = { APP_STORE_URL: 'https://apps.apple.com/app/id6756131450', GOOGLE_PLAY_URL: 'https://play.google.com/store/apps/details?id=com.makanofficial.makanapp' }
  const press = load('lib/press.ts', { '@/lib/links': links })
  const support = { SUPPORT_EMAIL: 'support@makanofficial.com' }
  const descriptions = { '@/messages/en.json': { default: english }, '@/messages/id.json': { default: indonesian } }
  const entity = load('lib/entity-schema.ts', { ...descriptions, '@/lib/links': links, '@/lib/press': press, '@/lib/support': support, '@/lib/site-metadata': metadata })
  const schema = load('components/SiteSchema.tsx', { '@/lib/entity-schema': entity, '@/lib/safe-json-ld': { safeJsonLd: JSON.stringify } })
  for (const [locale, messages] of [['en', english], ['id', indonesian]]) {
    const graph = JSON.parse(schema.default({ locale }).props.dangerouslySetInnerHTML.__html)['@graph']
    for (const type of ['Organization', 'WebSite', 'MobileApplication']) assert.equal(graph.find(item => item['@type'] === type).description, messages.Redesign.intro)
    assert.equal(graph.find(item => item['@type'] === 'MobileApplication').offers.price, '0')
    assert(!graph.some(item => item.aggregateRating), 'never invent a site rating from App Store reviews')
  }
  const llms = load('app/llms.txt/route.ts', { ...descriptions, '@/lib/press': press, '@/lib/links': links, '@/lib/support': support,
    '@/components/press/press-copy': load('components/press/press-copy.ts', {}),
    '@/components/switch/switch-copy': load('components/switch/switch-copy.ts', { '@/lib/support': support }),
    '@/lib/reviews': { getAllReviews: () => [{ slug: 'one', restaurant: { name: 'One' }, metaDescription: 'A first-hand meal story.' }] },
  }, { Response })
  const text = await llms.GET().text()
  assert(text.includes('> ' + english.Redesign.intro))
  assert(text.includes('https://www.makanofficial.com/places'))
  assert(text.includes(english.Redesign.restaurantbody))
  assert.doesNotMatch(text, /an Eat every time/)
})

test('an unavailable directory does not invent a zero-restaurant claim and recovers when its reader returns', async () => {
  let available = []
  const messages = JSON.parse(readFileSync('messages/en.json', 'utf8'))
  const withPick = { ...readers, '@/lib/searchable-places': searchReader([{ placeId: 'thin', notes: { always: 'Rice' } }]) }
  const route = load('app/[locale]/places/page.tsx', { ...withPick,
    '@/lib/place-directory': { getPlaceIndex: async () => available },
    '@/lib/site-metadata': metadata, '@/components/places/RestaurantDirectory': { default: 'directory' },
    'next-intl/server': { setRequestLocale() {}, getTranslations: async () => createTranslator({ locale: 'en', namespace: 'PlaceDirectory', messages }) },
  })
  let html = renderToStaticMarkup(await route.default({ params: Promise.resolve({ locale: 'en' }) }))
  assert(html.includes(messages.PlaceDirectory.unavailable))
  assert(!html.includes('<directory'))
  available = places
  html = renderToStaticMarkup(await route.default({ params: Promise.resolve({ locale: 'en' }) }))
  assert(html.includes('<directory'))
  assert(!html.includes(messages.PlaceDirectory.unavailable))
})

test('a city with four listed restaurants gets one directory link and one sitemap entry per language', async () => {
  const city = Array.from({ length: 4 }, (_, i) => ({ placeId: `ldn${i}`, slug: `ldn-${i}-abc12${i}`, name: `London ${i}`, city: 'London', indexable: true, meals: 2 }))
  const index = [...city, ...places]
  const cityReaders = { ...readers, '@/lib/place-directory': { getPlaceIndex: async () => index } }
  for (const locale of ['en', 'id']) {
    const messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
    const route = load('app/[locale]/places/page.tsx', { ...cityReaders,
      '@/lib/site-metadata': metadata, '@/components/places/RestaurantDirectory': { default: 'directory' },
      'next-intl/server': { setRequestLocale() {}, getTranslations: async namespace => createTranslator({ locale, messages, namespace: typeof namespace === 'string' ? namespace : namespace.namespace, onError(error) { throw error } }) },
    })
    const html = renderToStaticMarkup(await route.default({ params: Promise.resolve({ locale }) }))
    const prefix = locale === 'id' ? '/id' : ''
    assert(html.includes(`aria-label="${messages.CityPage.byCity}"`))
    assert.equal(html.match(/href="[^"]*\/places\/city\//g).length, 1)
    assert(html.includes(`href="${prefix}/places/city/london"`))
    assert(!html.includes('/places/city/jakarta'), 'one listed Jakarta restaurant is not a city page')
  }
  const map = load('app/sitemap.ts', { ...cityReaders, '@/lib/reviews': { getAllReviews: () => reviews } }, { Date: SourceDate }).default
  const urls = Array.from((await map()).map(entry => entry.url).filter(url => url.includes('/places/city/')))
  assert.deepEqual([...urls], ['https://www.makanofficial.com/places/city/london', 'https://www.makanofficial.com/id/places/city/london'])
})

test('an area over its floor gets one sitemap entry per language with hreflang; none under it', async () => {
  const withArea = load('app/sitemap.ts', { ...readers, '@/lib/area-directory': { getAreaPages: async () => [{ slug: 'canggu' }] },
    '@/lib/reviews': { getAllReviews: () => reviews } }, { Date: SourceDate }).default
  const urls = (await withArea()).filter(entry => entry.url.includes('/places/area/'))
  assert.deepEqual(JSON.parse(JSON.stringify(urls.map(entry => entry.url))), ['https://www.makanofficial.com/places/area/canggu', 'https://www.makanofficial.com/id/places/area/canggu'])
  assert.deepEqual(JSON.parse(JSON.stringify(urls[0].alternates.languages)), { en: urls[0].url, id: urls[1].url, 'x-default': urls[0].url })
  assert(!(await sitemap()).some(entry => entry.url.includes('/places/area/')))
})

test('only the explicit local preview hands the directory query and map view to Explore', async () => {
  const gate = (decision, fixtures, preview) => load('lib/home-preview.ts', {
    './decision-home': { DECISION_HOME: decision },
    './website-fixtures': { WEBSITE_FIXTURES: fixtures },
  }, { process: { env: { MAKAN_HOME_PREVIEW: preview } } })

  assert.equal(gate(true, true, undefined).HOME_PREVIEW, false)
  assert.equal(gate(true, false, '1').HOME_PREVIEW, false)
  assert.equal(gate(false, true, '1').HOME_PREVIEW, false)
  const enabled = gate(true, true, '1')
  assert.equal(enabled.HOME_PREVIEW, true)

  const route = load('app/[locale]/places/page.tsx', {
    ...readers,
    '@/lib/home-preview': enabled,
    '@/lib/site-metadata': metadata,
    '@/components/places/Explore': { default: 'explore' },
    'next-intl/server': { setRequestLocale() {} },
  })
  for (const locale of ['en', 'id']) {
    const query = { q: 'Café & Roti', view: 'map' }
    const tree = await route.default({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })
    assert.equal(tree.type, 'explore')
    assert.equal(tree.props.locale, locale)
    assert.deepEqual(await tree.props.searchParams, query)
  }
})
