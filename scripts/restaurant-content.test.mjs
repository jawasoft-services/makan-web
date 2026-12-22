import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { createTranslator } from 'next-intl'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
function lane(locale = 'en') {
  const modules = new Map(), messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
  let requestCaches = new Map()
  const state = { place: null, maitred: { status: 'unavailable' }, row: null, computedAt: '2026-11-09T12:00:00Z', reads: 0, standingsReads: 0, photoReads: 0, pickReads: 0 }
  function load(file) {
    file = relative(process.cwd(), resolve(file))
    if (modules.has(file)) return modules.get(file)
    const exports = {}; modules.set(file, exports)
    const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
    runInNewContext(code, { exports, URL, console, fetch() { throw Error('No network in source tests') }, require(id) {
      // Always exercise the public route, even if a local preview server is running.
      if (id === '@/lib/home-preview') return { HOME_PREVIEW: false }
      if (id === './MealGallery') return { MealGallery: () => null }
      if (id === 'react/jsx-runtime' || id === 'node:crypto') return require(id)
      if (id === 'react') return { cache: fn => (...args) => {
        if (!requestCaches.has(fn)) requestCaches.set(fn, new Map())
        const cache = requestCaches.get(fn), key = JSON.stringify(args)
        if (!cache.has(key)) cache.set(key, fn(...args))
        return cache.get(key)
      } }
      if (id === 'next-intl/server') return { setRequestLocale() {}, getTranslations: async namespace => createTranslator({ locale, messages, namespace: typeof namespace === 'string' ? namespace : namespace.namespace, onError(error) { throw error } }) }
      if (id === 'next/navigation') return { notFound() { throw Error('NOT_FOUND') }, permanentRedirect(url) { throw Error('REDIRECT:' + url) } }
      if (id === 'next/link') return { default: ({ children, ...props }) => { delete props.prefetch; return createElement('a', props, children) } }
      if (id === 'next/image') return { default: ({ ...props }) => { delete props.fill; delete props.priority; return createElement('img', props) } }
      // RM20773: the place page draws its Maître d’ with components/places/PlaceSeat (a usual card, or the seat chapter).
      // As the real component: the seat variant draws nothing beside a published usual.
      if (id === '@/components/places/PlaceSeat') return { default: ({ state, variant }) => variant === 'seat' && state.status === 'held' && state.venue.notes.always ? null : createElement('section', { 'data-maitred': state.status }, state.status === 'held' ? state.venue.notes.always : state.status) }
      // The app tile's link renders /app on the server and before hydration; a phone swaps in its store after (AppTileLink).
      if (id === '@/components/places/AppTileLink') return { default: ({ appPage, label, children }) => createElement('a', { href: appPage, 'aria-label': label }, children) }
      // The store buttons draw their words, so the tests can see which ask each place on the page makes.
      if (id === '@/components/site/StoreButtons') return { default: ({ children, location }) => createElement('a', { 'data-surface': location }, children) }
      if (id.startsWith('@/components/')) return id.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : { default: () => null }
      if (id === '@/lib/place-directory') return { getDirectoryPlace: async () => { state.reads++; return state.place }, getPlaceIndex: async () => state.index ?? [] }
      if (id === '@/lib/eat-standings') return { EVIDENCE_FLOOR: 10, CITY_FLOOR: 5, getEatStandings: async () => { state.standingsReads++; return { all: state.row ? [state.row] : [], cities: [], computedAt: state.computedAt } } }
      if (id === '@/lib/print-venues') return { getPrintVenue: () => state.printVenue ?? null }
      if (id === '@/lib/place-photo') return { getPlacePhoto: async () => { state.photoReads++; return null } }
      if (id === '@/lib/maitred') return { getMaitredStateAt: async () => { state.pickReads++; return state.maitred } }
      if (id === '@/lib/photo') return { mealPhotoUrl: (id, width) => `/api/photo/${id}/${width}` }
      if (id === '@/i18n/paths') return { localizePath: (lang, path) => `${lang === 'id' ? '/id' : ''}${path}` }
      if (id.startsWith('@/lib/')) return load(id.replace('@/', '') + (id === '@/lib/reviews' ? '/index.ts' : '.ts'))
      if (id.startsWith('.')) return load(resolve(dirname(file), id) + '.ts')
      if (id.startsWith('@/messages/')) return { default: JSON.parse(readFileSync(id.slice(2), 'utf8')) }
      throw Error('Unexpected test dependency: ' + id)
    } }, { filename: file })
    return exports
  }
  return { state, load, nextRequest() { requestCaches = new Map() } }
}
const place = (slug = 'kendal-street-kitchen-f7d46b') => ({
  placeId: 'public-venue', name: 'Kendal Street Kitchen', slug, where: { city: 'London', country: 'United Kingdom' }, cuisine: [], address: '', lat: null, lng: null, since: null, indexable: true, publicMealCount: 9,
  meals: [
    { id: 'public-meal', src: '/public.jpg', thumb: '', caption: 'PUBLIC CAPTION', username: 'public_person', at: '2026-11-05T12:00:00Z' },
    { id: 'public-meal-2', src: '/public-2.jpg', thumb: '', caption: 'SECOND CAPTION', username: 'public_person', at: '2026-11-04T12:00:00Z' },
  ],
})
const props = (locale, slug) => ({ params: Promise.resolve({ locale, slug }) })

test('reviews match stable venue hashes after a rename, never a similar name at another venue', () => {
  const registry = lane().load('lib/reviews/index.ts')
  assert.equal(registry.getReviewForPlace('renamed-venue-f7d46b').slug, 'kendal-street-kitchen')
  assert.equal(registry.getReviewForPlace('uli-new-name-8d3501').slug, 'uli-marylebone')
  assert.equal(registry.getReviewForPlace('kendal-street-kitchen-abcdef'), undefined)
  assert.equal(registry.getReviewForPlace('kendal-street-kitchen'), undefined)
  assert.equal(registry.getReviewForPlace('no-hash'), undefined)
})

for (const locale of ['en', 'id']) {
  test(`${locale}: firsthand advice has attribution, visit date, historical bill and a working editorial route`, async () => {
    const run = lane(locale); run.state.place = place()
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const [metadata, body] = await Promise.all([route.generateMetadata(props(locale, run.state.place.slug)), route.default(props(locale, run.state.place.slug))])
    const html = renderToStaticMarkup(body)
    assert.match(html, /Our standouts were the harissa prawns/)
    assert.match(html, /lang="en"/)
    assert.match(html, /Devon Makepeace/)
    assert.match(html, /datetime="2026-06-15"/i)
    assert.match(html, /£82.13/)
    assert.match(html, /href="\/blog\/kendal-street-kitchen"/)
    assert(html.indexOf('id="what-to-order"') < html.indexOf('id="meals"'))
    // One template (19 Dec 2026): the Maître d’ state sits in "What to order", after the review and above the meals.
    assert(html.indexOf('Our standouts') < html.indexOf('data-maitred="unavailable"'))
    assert(html.indexOf('data-maitred="unavailable"') < html.indexOf('id="meals"'))
    // A place without stored coordinates (ULI Marylebone) still gets Directions, found from its place id.
    assert.match(html, /href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=Kendal%20Street%20Kitchen&amp;destination_place_id=public-venue"/)
    // The hero opens the venue in Makan; "+ Post a meal here" stays in "Eaten here?".
    const words = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
    const hero = html.slice(html.indexOf('class="btns pk-visit"'), html.indexOf('class="pk-scan"'))
    assert(hero.includes(words.PlaceLink.open)); assert(!hero.includes(words.Places.postMeal))
    // No diner's dish here, so the table scan asks for a verdict (22 Dec 2026).
    assert.equal(html.split(`+ ${words.Places.postMeal}`).length - 1, 1); assert(html.includes(words.Places.scanVerdict))
    assert.equal(run.state.reads, 1, 'Metadata and body must share one venue read')
    assert.equal(run.state.standingsReads, 1, 'Metadata, body and city lookup must share standings')
    assert.equal(run.state.photoReads, 1)
    assert.match(metadata.description, /15 (June|Juni) 2026/)
    assert.equal(metadata.alternates.canonical, `https://www.makanofficial.com${locale === 'id' ? '/id' : ''}/places/${run.state.place.slug}`)
  })

  test(`${locale}: one read for metadata and HTML, a safe attributed order and an independent dated review`, async () => {
    const run = lane(locale)
    run.state.place = { ...place(), indexable: false }
    const dish = 'Sambal </script><b> & rice'
    run.state.maitred = { status: 'held', venue: { holderName: 'PRIVATE HOLDER', notes: { always: dish } } }
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const render = async () => {
      const params = props(locale, run.state.place.slug)
      const [meta, page] = await Promise.all([route.generateMetadata(params), route.default(params)])
      const html = renderToStaticMarkup(page)
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
      assert.equal(schema.description, meta.description)
      assert.equal(schema.subjectOf.dateModified, undefined)
      assert.doesNotMatch(JSON.stringify([meta, schema]), /PRIVATE HOLDER|PUBLIC CAPTION|public_person/)
      return { meta, html, order: schema.subjectOf.hasPart, citation: schema.subjectOf.citation }
    }
    const { meta, html, order, citation } = await render()
    assert.equal(run.state.pickReads, 1)
    assert.equal(meta.robots, undefined)
    assert(meta.description.includes(dish))
    assert.equal(order.text, meta.description)
    assert.equal(order.url, meta.alternates.canonical + '#what-to-order')
    assert.equal(order.citation, undefined)
    assert.equal(citation.author.name, 'Devon Makepeace')
    assert.match(citation.abstract, /harissa prawns/)
    assert.match(citation.url, /\/blog\/kendal-street-kitchen$/)
    assert.doesNotMatch(html, /<\/script><b>|PRIVATE HOLDER/)
    run.state.maitred = { status: 'disabled' }; run.nextRequest()
    const review = await render()
    assert.equal(review.meta.robots, undefined)
    assert.match(review.meta.description, /harissa prawns/)
    assert.match(review.meta.description, /15 (June|Juni) 2026/)
    assert.doesNotMatch(review.html, /Sambal/)
    run.state.place = { ...place('different-venue-aaa111'), indexable: false }; run.nextRequest()
    const none = await render()
    assert.equal(none.meta.robots.index, false)
    assert.equal(none.order, undefined)
  })

  test(`${locale}: one template: every Maître d’ state answers in "What to order", above the meals`, async () => {
    const run = lane(locale); run.state.place = place('other-venue-abcdef')
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    for (const status of ['vacant', 'unavailable', 'disabled', 'unresolved', 'held']) {
      run.state.maitred = status === 'held' ? { status, venue: { notes: { always: '' } } } : { status }
      run.nextRequest()
      const html = renderToStaticMarkup(await route.default(props(locale, run.state.place.slug)))
      assert.doesNotMatch(html, /Our standouts/)
      assert(html.indexOf('id="what-to-order"') < html.indexOf('data-maitred='))
      assert(html.indexOf('data-maitred=') < html.indexOf('id="meals"'))
      // The empty state's line, only where no card already says it (a holder's card does).
      const noNote = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).Places.maitredNoNote
      assert.equal(html.includes(noNote.replace(/’/g, '&#x27;').replace(/'/g, '&#x27;')) || html.includes(noNote), status !== 'held')
    }
    run.state.maitred = { status: 'held', venue: { notes: { always: 'PUBLISHED USUAL' } } }; run.nextRequest()
    const html = renderToStaticMarkup(await route.default(props(locale, run.state.place.slug)))
    assert(html.indexOf('PUBLISHED USUAL') < html.indexOf('id="meals"'))
    // Table scans (17 Dec 2026): a published usual is also drawn inside the hero's .pk-scan block, which CSS shows only on
    // ?src=table visits. Every other copy is the one in "What to order".
    const scan = html.slice(html.indexOf('class="pk-scan"'), html.indexOf('class="pk-crown"'))
    assert.equal((scan.match(/data-maitred=/g) || []).length, 1)
    // Crown shares (19 Dec 2026, L3): one more copy under "+ Post a meal here", in .pk-crown, which CSS shows only on
    // ?src=crown visits (and then hides the one in "What to order").
    const crown = html.slice(html.indexOf('class="pk-crown"'), html.indexOf('id="what-to-order"'))
    assert.equal((crown.match(/data-maitred=/g) || []).length, 1)
    assert(html.indexOf('class="btns pk-visit"') < html.indexOf('class="pk-crown"'))
    assert.equal((html.match(/data-maitred=/g) || []).length, 3)
    assert.doesNotMatch(html, /href="\/blog\//)
  })

  test(`${locale}: removed venues disappear on the next request and old slugs redirect before rendering advice`, async () => {
    const run = lane(locale); run.state.place = place(); const route = run.load('app/[locale]/places/[slug]/page.tsx')
    await route.default(props(locale, run.state.place.slug))
    run.state.place = null; run.nextRequest()
    assert.deepEqual(Object.keys(await route.generateMetadata(props(locale, 'kendal-street-kitchen-f7d46b'))), [])
    await assert.rejects(route.default(props(locale, 'kendal-street-kitchen-f7d46b')), /NOT_FOUND/)
    run.state.place = place('new-name-f7d46b'); run.nextRequest()
    await assert.rejects(route.default(props(locale, 'kendal-street-kitchen-f7d46b')), /REDIRECT:/)
    const html = renderToStaticMarkup(await route.default(props(locale, 'new-name-f7d46b')))
    assert.match(html, /Our standouts were the harissa prawns/)
  })
}

test('both article pages link to the mapped venue and share real photos without rewriting the authored review', async () => {
  const run = lane(), registry = run.load('lib/reviews/index.ts'), article = run.load('components/blog/ReviewArticle.tsx'), blog = run.load('app/[locale]/blog/[slug]/page.tsx')
  for (const review of registry.getAllReviews()) {
    const html = renderToStaticMarkup(article.ReviewArticle({ review }))
    assert(html.includes(`/places/${review.restaurant.makanSlug}`))
    assert(html.toLowerCase().includes('datetime="' + review.visitDate + '"'))
    const meta = await blog.generateMetadata({ params: Promise.resolve({ slug: review.slug }) })
    assert.equal(meta.openGraph.images[0].url, 'https://www.makanofficial.com' + review.meals.find(m => m.photo).photo)
    assert.equal(meta.twitter.images[0].url, meta.openGraph.images[0].url)
    assert.equal(meta.openGraph.modifiedTime, review.dateModified)
  }
  assert.match(renderToStaticMarkup(article.ReviewArticle({ review: registry.getReview('uli-marylebone') })), /didn&#x27;t feel the food justified the cost/)
})

test('article schema connects to the same venue, founder and organization entities and never invents ratings', () => {
  const run = lane(), registry = run.load('lib/reviews/index.ts'), schema = run.load('components/blog/ReviewSchema.tsx')
  for (const review of registry.getAllReviews()) {
    const graph = JSON.parse(schema.ReviewSchema({ review }).props.dangerouslySetInnerHTML.__html)['@graph']
    const article = graph.find(n => n['@type'] === 'BlogPosting')
    assert.equal(article.about['@id'], 'https://www.makanofficial.com/places/' + review.restaurant.makanSlug + '#restaurant')
    const restaurant = graph.find(n => n['@type'] === 'Restaurant' && n['@id'] === article.about['@id'])
    assert.deepEqual(restaurant.image, article.image)
    assert(!graph.some(n => n['@type'] === 'Review'), 'Unscored editorial articles must not emit incomplete review snippets')
    assert.equal(article.author['@id'], 'https://www.makanofficial.com/#founder')
    assert.equal(article.publisher['@id'], 'https://www.makanofficial.com/#organization')
    assert(!graph.some(n => n.reviewRating || n.aggregateRating))
  }
})

test('ranked and below-floor body states retain their standings after the gallery', async () => {
  const run = lane(); run.state.place = place('other-venue-abcdef'); const route = run.load('app/[locale]/places/[slug]/page.tsx')
  for (const row of [{ placeId: 'public-venue', rank: 2, cityRank: null, eats: 11, yeets: 4, matchups: 15, eatRate: 11 / 15 }, { placeId: 'public-venue', rank: null, cityRank: null, eats: 1, yeets: 1, matchups: 2, eatRate: .5 }]) {
    run.state.row = row; run.nextRequest(); const html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
    assert(html.indexOf('id="meals"') < html.indexOf('pk-stand"'))
    assert.match(html, row.rank ? /#2 in the Eat or Yeet standings/ : /2\/10/)
  }
})

for (const locale of ['en', 'id']) {
  test(`${locale}: a table scan shows two of the diners' photos first, the recommended dish leading, then the app, then the ask`, async () => {
    const words = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).Places
    const run = lane(locale); const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const meal = (n, caption) => ({ ...place().meals[0], id: `scan-meal-${n}`, caption })
    const render = async (meals, extra = {}) => {
      run.state.place = { ...place('other-venue-abcdef'), publicMealCount: meals.length, meals, ...extra }; run.nextRequest()
      const html = renderToStaticMarkup(await route.default(props(locale, 'other-venue-abcdef')))
      const block = html.slice(html.indexOf('class="pk-scan"'), html.indexOf('class="pk-own"'))
      return { html, block, photos: [...block.matchAll(/api\/photo\/(scan-meal-\d)/g)].map(m => m[1]) }
    }
    run.state.maitred = { status: 'held', venue: { notes: { always: 'Pork Laksa' } } }
    const three = [meal(1, 'Date cake'), meal(2, 'Carpaccio'), meal(3, 'pork laksa!')]
    const full = await render(three)
    assert.deepEqual(full.photos, ['scan-meal-3', 'scan-meal-1'])
    assert(full.block.indexOf('scan-meal-1') < full.block.indexOf(words.scanKeepHead))
    assert(full.block.indexOf(words.scanKeepHead) < full.block.indexOf(words.scanGet))
    assert(!full.block.includes(words.scanHeldHead))
    assert(full.html.indexOf('class="ch pk-scan-ask"') > full.html.indexOf('id="meals"'))
    // A scan's grid keeps only the meals the first screen did not show.
    assert.equal((full.html.match(/class="pk-scan-shown"/g) || []).length, 1)
    assert.doesNotMatch(full.html, /data-scan-empty/)
    // No caption names the dish: the newest two, in order.
    assert.deepEqual((await render(three.slice(0, 2))).photos, ['scan-meal-1', 'scan-meal-2'])
    assert.match((await render(three.slice(0, 2))).html, /data-scan-empty/)
    const one = await render(three.slice(0, 1))
    assert.deepEqual(one.photos, ['scan-meal-1']); assert.match(one.block, /pk-scan-ph one/)
    // No public meals: the ask stays in the hero, as before.
    const none = await render([])
    assert(none.block.includes(words.postMeal)); assert(!none.block.includes(words.scanGet)); assert.doesNotMatch(none.html, /pk-scan-ask/)
  })

  // D-036 (Devon, 22 Dec 2026): a diner's dish, else the restaurant's own first dish, else the ask for a verdict.
  test(`${locale}: a table scan without a diner's dish labels the restaurant's own, or asks for a verdict`, async () => {
    const words = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).Places
    const text = html => html.replace(/&#x27;/g, "'")
    const run = lane(locale); const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const meal = (n, caption) => ({ ...place().meals[0], id: `scan-meal-${n}`, caption })
    const render = async (maitred, dish, meals = []) => {
      run.state.maitred = maitred; run.state.printVenue = dish ? { dish } : null
      run.state.place = { ...place('other-venue-abcdef'), publicMealCount: meals.length, meals }; run.nextRequest()
      const html = text(renderToStaticMarkup(await route.default(props(locale, 'other-venue-abcdef'))))
      return { html, block: html.slice(html.indexOf('class="pk-scan"'), html.indexOf('class="pk-own"')) }
    }
    const noDish = [{ status: 'unavailable' }, { status: 'vacant' }, { status: 'unresolved' }, { status: 'held', venue: { notes: { always: '' } } }]
    for (const maitred of noDish) {
      const house = await render(maitred, 'Crab linguine')
      assert(house.block.indexOf(words.scanHouseLabel) < house.block.indexOf('Crab linguine'))
      assert(house.block.includes(words.scanVerdictHouse) && house.block.includes(words.scanVerdictBody) && house.block.includes(words.scanVerdict))
      assert(!house.block.includes('data-maitred'), "the restaurant's dish never wears the Maître d' card")
      // Only the scan block names it: the rest of the page, its search text and its schema never do.
      assert.equal(house.html.split('Crab linguine').length - 1, 1)
      const none = await render(maitred, '')
      assert.doesNotMatch(none.block, /pk-house/)
      assert(none.block.includes(words.scanVerdictHead) && none.block.includes(words.scanVerdict)); assert(!none.block.includes(words.scanGet))
    }
    // A diner takes over: the restaurant's dish goes, with no edit to its entry.
    const taken = await render({ status: 'held', venue: { notes: { always: 'Pork Laksa' } } }, 'Crab linguine', [meal(1, 'Date cake')])
    assert(taken.block.includes('Pork Laksa')); assert.doesNotMatch(taken.html, /Crab linguine|pk-house/); assert(!taken.block.includes(words.scanVerdict))
    // Photos carry their dish names here, and a meal without a caption goes last.
    const photos = await render({ status: 'vacant' }, '', [meal(1, ''), meal(2, 'Carpaccio'), meal(3, 'Date cake')])
    assert.deepEqual([...photos.block.matchAll(/photo\/(scan-meal-\d)/g)].map(m => m[1]), ['scan-meal-2', 'scan-meal-3'])
    assert.match(photos.block, /<b>Carpaccio<\/b>/)
    // While the title is paused, the page does not offer it.
    const paused = await render({ status: 'disabled' }, '')
    assert(!paused.block.includes('Maître')); assert(paused.block.includes(words.postMeal))
  })
}

test('the hero meal is not repeated in the gallery, and a one-meal place has no empty gallery', async () => {
  const run = lane(); run.state.place = place('other-venue-abcdef'); const route = run.load('app/[locale]/places/[slug]/page.tsx')
  let html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
  // Website photo protection (Devon, 2 Dec 2026): photos are addressed by meal id; a meal's file address is nowhere in the page.
  // Table scans (22 Dec 2026) draw their own copies, hidden everywhere else: two in .pk-scan-ph, and the hero meal in the
  // grid as .pk-scan-only. Without those copies, each meal is on the page once.
  const visible = html.replace(/<div class="pk-scan-ph.*?<\/div>/s, '').replace(/<li class="pk-scan-only".*?<\/li>/s, '')
  assert.equal((visible.match(/src="\/api\/photo\/public-meal\/\d+"/g) || []).length, 1)
  assert.equal((visible.match(/src="\/api\/photo\/public-meal-2\/\d+"/g) || []).length, 1)
  assert.match(html, /src="\/api\/photo\/public-meal\/720"/); assert.match(html, /src="\/api\/photo\/public-meal-2\/480"/)
  assert.doesNotMatch(html, /public(-2)?\.jpg/)
  assert(visible.indexOf('SECOND CAPTION') > visible.indexOf('id="meals"'))
  // Funnel (Devon, 18 Dec 2026): the hero asks the diner to post (StoreButtons, stubbed here) in place of the See the
  // meals jump link, and gives the owner one line to claim.
  assert.doesNotMatch(html, /href="#meals"/)
  assert.match(html, /class="pk-own"[^>]*>Is this your place\? <a href="\/claim\/other-venue-abcdef">Claim this place<\/a>/)
  run.state.place = { ...place('other-venue-abcdef'), meals: place().meals.slice(0, 1) }; run.nextRequest()
  html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
  assert.match(html, /PUBLIC CAPTION/)
  assert.doesNotMatch(html, /id="meals"|href="#meals"/)
})

test('a branch after a pipe or dash is set as its own line, never a stray "|" in the heading', async () => {
  for (const [name, main, area] of [['The Hart | Marylebone', 'The Hart', 'Marylebone'], ['Roti King - Euston', 'Roti King', 'Euston'],
    ['Sushi Bar | Shop 3, Level 2, Grand Indonesia Mall', 'Sushi Bar', 'Shop 3, Level 2, Grand Indonesia Mall'], ['Sate Bar | Seminyak | Bali', 'Sate Bar', 'Seminyak, Bali']]) {
    const run = lane(); run.state.place = { ...place('other-venue-abcdef'), name }; const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
    const h1 = html.match(/<h1[^>]*>(.*?)<\/h1>/s)[1]
    assert(h1.startsWith(main))
    assert.match(h1, new RegExp(`<span class="pk-area">${area}</span>`))
    assert.doesNotMatch(h1, /\|/)
    assert.match(html, new RegExp(`What people ate at ${main}<`))
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ''), /\|/)
    const meta = await route.generateMetadata(props('en', run.state.place.slug))
    assert.doesNotMatch(meta.title?.absolute ?? String(meta.title), /\|/)
    assert.doesNotMatch(meta.description, /\|/)
  }
})

test('unknown modification dates stay absent and EN/ID venue pages identify the same restaurant separately from the page', async () => {
  const ids = []
  for (const locale of ['en', 'id']) {
    const run = lane(locale); run.state.place = place(); run.state.computedAt = ''
    const html = renderToStaticMarkup(await run.load('app/[locale]/places/[slug]/page.tsx').default(props(locale, run.state.place.slug)))
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
    assert.equal(schema.subjectOf.dateModified, undefined)
    assert.notEqual(schema['@id'], schema.subjectOf['@id'])
    assert.equal(schema.subjectOf.mainEntity['@id'], schema['@id'])
    ids.push(schema['@id'])
  }
  assert.equal(ids[0], ids[1])
})

for (const locale of ['en', 'id']) test(`${locale}: the crumb's city opens the city page when the city has one, else stays plain`, async () => {
  const prefix = locale === 'id' ? '/id' : ''
  const crumb = async (index) => {
    const run = lane(locale); run.state.place = place(); run.state.index = index
    const body = await run.load('app/[locale]/places/[slug]/page.tsx').default(props(locale, run.state.place.slug))
    return renderToStaticMarkup(body)
  }
  const london = Array.from({ length: 4 }, (_, i) => ({ placeId: `ldn${i}`, slug: `ldn-${i}-abc12${i}`, hash: `abc12${i}`, name: `London ${i}`, city: 'London', indexable: true, meals: 2 }))
  const linked = await crumb(london)
  assert.match(linked, new RegExp(`<p class="pk-crumb"[^>]*>.*<a href="${prefix}/places/city/london">London</a>`))
  assert.match(linked, new RegExp(`"item":"https://www.makanofficial.com${prefix}/places/city/london"`))
  const plain = await crumb(london.slice(0, 3))
  assert.doesNotMatch(plain, /\/places\/city\//)
})

test('a long tail without a number stays part of the name', async () => {
  for (const name of ['Bread, Butter & Wine | Soho', 'Fish, Chips and Peas', 'Plaza Khao Gaeng']) {
    const run = lane(); run.state.place = { ...place('other-venue-abcdef'), name }; const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
    assert.doesNotMatch(html.match(/<h1[^>]*>(.*?)<\/h1>/s)[1], /pk-area|\|/)
  }
})

// Website photo protection (Devon, 2 Dec 2026, option A, "A: sixth tile"): where the six photos stop, the grid's last
// tile says how many more public meals the place has and opens the app. Its words are existing site copy.
test('the grid ends with the app tile: the number of meals not shown, in English and Bahasa, and only when there are more', async () => {
  const run = lane(); run.state.place = place('other-venue-abcdef'); let route = run.load('app/[locale]/places/[slug]/page.tsx')
  let html = renderToStaticMarkup(await route.default(props('en', run.state.place.slug)))
  // 9 public meals, 2 shown here (the hero and one tile): 7 more.
  assert.match(html, /<li class="pk-more"[^>]*><a href="\/app" aria-label="Get the app, 9 meals on Makan"><span class="pk-more-n" aria-hidden="true">\+7<\/span><b>Get the app<\/b><span>9 meals on Makan<\/span><\/a><\/li><\/ul>/)
  assert.equal((html.match(/pk-more"/g) || []).length, 1)
  // Every public meal is already on the page: no tile. A one-meal place has no grid, so no tile either.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 2 }; run.nextRequest()
  assert.doesNotMatch(renderToStaticMarkup(await route.default(props('en', run.state.place.slug))), /pk-more/)
  run.state.place = { ...place('other-venue-abcdef'), meals: place().meals.slice(0, 1) }; run.nextRequest()
  assert.doesNotMatch(renderToStaticMarkup(await route.default(props('en', run.state.place.slug))), /pk-more/)
  // A count from before the cap that is lower than the meals listed never shows a negative number.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 1 }; run.nextRequest()
  assert.doesNotMatch(renderToStaticMarkup(await route.default(props('en', run.state.place.slug))), /pk-more/)
  // A long number takes the smaller size so it stays inside the tile.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 1236 }; run.nextRequest()
  assert.match(renderToStaticMarkup(await route.default(props('en', run.state.place.slug))), /<span class="pk-more-n long" aria-hidden="true">\+1,234<\/span>/)
  const bahasa = lane('id'); bahasa.state.place = place('other-venue-abcdef'); route = bahasa.load('app/[locale]/places/[slug]/page.tsx')
  html = renderToStaticMarkup(await route.default(props('id', bahasa.state.place.slug)))
  assert.match(html, /<a href="\/id\/app" aria-label="Unduh aplikasinya, 9 makanan di Makan"><span class="pk-more-n" aria-hidden="true">\+7<\/span><b>Unduh aplikasinya<\/b><span>9 makanan di Makan<\/span><\/a>/)
})
