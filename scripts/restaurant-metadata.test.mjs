import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { createTranslator } from 'next-intl'

const routeFile = 'app/[locale]/places/[slug]/page.tsx'
const unusedImports = new Set([
  'react/jsx-runtime', 'next/navigation', 'next/image', 'next/link',
  '@/components/PlayfulArrow', '@/components/Footer', '@/components/PlaceMaitred', '@/components/SiteSchema',
  '@/components/home/StoreLink', '@/components/map/PlacesMapLoader',
  '@/lib/place-photo', '@/lib/maitred', '@/i18n/paths', '@/lib/photo', '@/lib/safe-json-ld',
  '@/components/standings/public-pages.module.css',
  // RM20773: the rebuilt place page's own parts.
  '@/components/places/PlaceDishCard', '@/components/site/StoreButtons', '@/lib/local-photo',
  // The app tile's phone-store link (18 Dec 2026).
  '@/components/places/AppTileLink',
  // The venue's place link carried through a phone's install (18 Dec 2026), body only.
  '@/lib/store-carry',
  // Schema only: the page's JSON-LD country code, not its metadata.
  '@/lib/country-code',
  // The crumb's city page link, body only.
  '@/lib/city-pages',
  // The card's photo of the dish, body only.
  '@/lib/pick-photo',
])

// Execute the real metadata exports with fixture readers; no database or paid provider imports.
function loadModule(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  })
  const exports = {}
  runInNewContext(outputText, {
    exports, URL,
    require(id) {
      if (id in dependencies) return dependencies[id]
      assert.ok(unusedImports.has(id), `Unexpected import: ${id}`)
      return {}
    },
  }, { filename: file })
  return exports
}

const metadata = loadModule('lib/site-metadata.ts')
const base = {
  placeId: 'fixture', name: 'Mata Berawa', slug: 'mata-berawa-147116',
  where: { city: 'Berawa, Bali', country: 'Indonesia' },
  meals: [{ caption: 'PRIVATE SENTINEL', username: 'PRIVATE USER' }, {}], indexable: true,
}

async function render(locale, place, row = null, state = { status: 'unavailable' }, makanPick = null) {
  const messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
  const route = loadModule(routeFile, {
    'react': { cache: fn => fn },
    '@/lib/home-preview': { HOME_PREVIEW: false },
    '@/lib/venue-name': loadModule('lib/venue-name.ts'),
    '@/lib/maitred': { getMaitredStateAt: async () => state },
    // Makan's own choice decides only which title is true: its dish is never search copy or a reason to index.
    '@/lib/makan-pick-source': { getMakanPick: async () => makanPick },
    '@/lib/restaurant-search': loadModule('lib/restaurant-search.ts', { '@/lib/reviews': { getReviewForPlace: () => undefined } }),
    '@/lib/site-metadata': metadata,
    '@/lib/place-directory': { getDirectoryPlace: async () => place },
    '@/lib/eat-standings': { getEatStandings: async () => ({ all: row ? [row] : [] }) },
    'next-intl/server': {
      getTranslations: async () => createTranslator({
        locale, messages, namespace: 'Places', onError(error) { throw error },
      }),
    },
  })
  return route.generateMetadata({ params: Promise.resolve({ locale, slug: 'old-name-147116' }) })
}

for (const locale of ['en', 'id']) {
  test(`${locale}: public photos, location and canonical/social parity`, async () => {
    const result = await render(locale, base)
    assert.equal(result.title, locale === 'en'
      ? 'Mata Berawa, Berawa, Bali: what people ate'
      : 'Mata Berawa, Berawa, Bali: yang dimakan pengunjung')
    assert.equal(result.description, locale === 'en'
      ? 'See what diners ate at Mata Berawa, Berawa, Bali, Indonesia: 2 public meals, original food photos and their captions on Makan.'
      : 'Lihat makanan yang dibagikan pengunjung di Mata Berawa, Berawa, Bali, Indonesia: 2 makanan publik, foto asli, dan caption mereka di Makan.')
    const path = `${locale === 'id' ? '/id' : ''}/places/${base.slug}`
    assert.equal(result.alternates.canonical, metadata.SITE_URL + path)
    assert.equal(result.alternates.languages.en, `${metadata.SITE_URL}/places/${base.slug}`)
    assert.equal(result.alternates.languages.id, `${metadata.SITE_URL}/id/places/${base.slug}`)
    assert.equal(result.alternates.languages['x-default'], result.alternates.languages.en)
    assert.equal(result.openGraph.title, result.title)
    assert.equal(result.twitter.description, result.description)
    assert.equal(result.openGraph.images[0].url, metadata.SITE_URL + path + '/opengraph-image')
    assert.equal(result.robots, undefined)
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE SENTINEL|PRIVATE USER/)
  })

  test(`${locale}: a public pick is searchable without photos, withdrawn and empty picks are not`, async () => {
    const thin = { ...base, indexable: false, meals: [] }
    const held = { status: 'held', venue: { holderName: 'PRIVATE USER', notes: { always: 'Sate lilit', tip: 'PRIVATE SENTINEL' } } }
    const meta = await render(locale, thin, null, held)
    assert.equal(meta.robots, undefined)
    const original = await render(locale, thin)
    assert.equal(meta.title, original.title)
    assert.deepEqual(meta.openGraph, original.openGraph)
    assert.deepEqual(meta.twitter, original.twitter)
    assert.match(meta.description, /Mata Berawa, Berawa, Bali, Indonesia/)
    assert.match(meta.description, /Sate lilit/)
    assert.doesNotMatch(meta.openGraph.description, /Sate lilit/)
    assert.doesNotMatch(JSON.stringify(meta), /PRIVATE/)
    for (const state of [{status: 'disabled'}, {status: 'vacant'}, {status: 'unavailable'}, {status: 'unresolved'},
      {status: 'held', venue: { notes: { always: '   ', why: 'PRIVATE' } }}]) {
      const withdrawn = await render(locale, thin, null, state)
      assert.equal(withdrawn.robots.index, false)
      assert.doesNotMatch(JSON.stringify(withdrawn), /what to order|pilihan pesanan|Sate lilit|PRIVATE/)
    }
  })

  test(`${locale}: only a place whose page names a dish has a title that promises one`, async () => {
    const order = locale === 'en' ? /: what to order$/ : /: pilihan pesanan$/, ate = locale === 'en' ? /: what people ate$/ : /: yang dimakan pengunjung$/
    const held = always => ({ status: 'held', venue: { notes: { always } } })
    assert.match((await render(locale, base, null, held('Sate lilit'))).title, order)
    assert.match((await render(locale, base, null, held('  '))).title, ate)
    const picked = await render(locale, base, null, { status: 'vacant' }, { name: 'MAKAN DISH' })
    assert.match(picked.title, order)
    assert.doesNotMatch(JSON.stringify(picked), /MAKAN DISH/)
    for (const status of ['vacant', 'unavailable', 'unresolved', 'disabled']) assert.match((await render(locale, base, null, { status })).title, ate, status)
    // No meals and no order: neither promise.
    assert.equal((await render(locale, { ...base, meals: [] })).title, 'Mata Berawa, Berawa, Bali | Makan')
    // A pick is not a reason to index.
    assert.equal((await render(locale, { ...base, indexable: false }, null, { status: 'vacant' }, { name: 'MAKAN DISH' })).robots.index, false)
  })

  test(`${locale}: a rank never changes the description, and one meal reads as one`, async () => {
    const row = { placeId: base.placeId, rank: 2, eats: 1, matchups: 15 }
    for (const meals of [[{}], [{}, {}], []]) {
      const place = { ...base, meals }, ranked = await render(locale, place, row), plain = await render(locale, place)
      assert.equal(ranked.description, plain.description)
      assert.equal(ranked.openGraph.description, plain.openGraph.description)
      assert.doesNotMatch(JSON.stringify(ranked), /Eats|standings|#2|peringkat/)
    }
    const one = await render(locale, { ...base, meals: [{}] }, row)
    for (const text of [one.description, one.openGraph.description]) assert.match(text, locale === 'en' ? /See 1 public meal saved/ : /Lihat 1 makanan publik/)
  })

  test(`${locale}: missing location and empty evidence stay honest`, async () => {
    const result = await render(locale, { ...base, name: 'A & B’s <Kitchen>', where: null, meals: [], publicMealCount: 7 })
    assert.equal(result.title, locale === 'en' ? 'A & B’s <Kitchen>: what people ate' : 'A & B’s <Kitchen>: yang dimakan pengunjung')
    assert.match(result.openGraph.description, /7/)
    assert.equal(result.description, locale === 'en'
      ? 'A & B’s <Kitchen>. No public meal photos are available yet.'
      : 'A & B’s <Kitchen>. Belum ada foto makanan publik.')
  })

  test(`${locale}: below-floor rank stays absent and index eligibility is preserved`, async () => {
    const thin = { ...base, indexable: false, meals: [{}] }
    const result = await render(locale, thin)
    assert.equal(result.robots.index, false)
    assert.equal(result.robots.follow, true)
    const comparison = await render(locale, thin, { placeId: base.placeId, rank: null, matchups: 1, eats: 1 })
    assert.equal(comparison.robots, undefined)
    assert.doesNotMatch(comparison.description, /standings|peringkat|#null/)
  })

  test(`${locale}: deleted or unavailable restaurant has no metadata`, async () => {
    assert.equal(Object.keys(await render(locale, null)).length, 0)
  })
}
