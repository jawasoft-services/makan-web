import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { createTranslator } from 'next-intl'
import { cloneElement, createElement, isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
function lane(locale = 'en') {
  const modules = new Map(), messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
  let requestCaches = new Map()
  const state = { place: null, maitred: { status: 'unavailable' }, row: null, computedAt: '2026-11-09T12:00:00Z', reads: 0, standingsReads: 0, photoReads: 0, pickReads: 0, photoAsks: [] }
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
      // The answer card runs for real (draw() below awaits it); only its photo lookup, which reads the database, is given.
      if (id === '@/components/places/PlaceDishCard') return load('components/places/PlaceDishCard.tsx')
      if (id === '@/components/site/routes') return { siteHref: (lang, path) => `${lang === 'id' ? '/id' : ''}${path}` }
      if (id === '@/lib/pick-photo') return { dishPhotoMealId: async (_, dish) => { state.photoAsks.push(dish); return state.dishMealId ?? null } }
      // The app tile's link renders /app on the server and before hydration; a phone swaps in its store after (AppTileLink).
      if (id === '@/components/places/AppTileLink') return { default: ({ appPage, label, children }) => createElement('a', { href: appPage, 'aria-label': label }, children) }
      // The store buttons draw their words, so the tests can see which ask each place on the page makes.
      if (id === '@/components/site/StoreButtons') return { default: ({ children, location }) => createElement('a', { 'data-surface': location }, children) }
      if (id.startsWith('@/components/')) return id.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : { default: () => null }
      if (id === '@/lib/place-directory') return { getDirectoryPlace: async () => { state.reads++; return state.place }, getPlaceIndex: async () => state.index ?? [] }
      if (id === '@/lib/eat-standings') return { EVIDENCE_FLOOR: 10, CITY_FLOOR: 5, getEatStandings: async () => { state.standingsReads++; return { all: state.row ? [state.row] : [], cities: [], computedAt: state.computedAt } } }
      if (id === '@/lib/place-photo') return { getPlacePhoto: async () => { state.photoReads++; return null } }
      if (id === '@/lib/maitred') return { getMaitredStateAt: async () => { state.pickReads++; return state.maitred }, getMaitredDirectory: async () => ({ status: state.listDown ? 'unavailable' : 'ready', venues: [] }) }
      // The Makan pick's own rules run for real over a stored pick and a readable, or unreadable, Maître d’ list.
      if (id === 'server-only') return {}
      if (id.endsWith('/website-fixtures')) return { WEBSITE_FIXTURES: false }
      if (id === '@/lib/public-venues') return { getPublicVenues: async () => state.makanPick ? [{ placeId: state.place.placeId, makanPick: state.makanPick }] : [] }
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
// Static rendering cannot wait for an async server component, so the page's one (the answer card) is resolved first.
async function draw(run, body) {
  const Card = run.load('components/places/PlaceDishCard.tsx').default
  const walk = async node => {
    if (Array.isArray(node)) return Promise.all(node.map(walk))
    if (!isValidElement(node)) return node
    if (node.type === Card) return walk(await Card(node.props))
    const kids = node.props.children
    if (kids === undefined) return node
    return Array.isArray(kids) ? cloneElement(node, {}, ...await walk(kids)) : cloneElement(node, {}, await walk(kids))
  }
  return renderToStaticMarkup(await walk(body))
}
// The table scan's copies of two meals, hidden from everyone else (22 Dec 2026).
const SCAN_PHOTOS = /<div class="pk-scan-ph(?: one)?">.*?<\/div>/s
const card = html => html.slice(html.indexOf('class="mdcard pk-dish"'), html.indexOf('class="btns pk-visit"'))
const copy = (locale, key) => key.split('.').reduce((o, k) => o[k], JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')))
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
    const html = await draw(run, body)
    assert.match(html, /Our standouts were the harissa prawns/)
    assert.match(html, /lang="en"/)
    assert.match(html, /Devon Makepeace/)
    assert.match(html, /datetime="2026-06-15"/i)
    assert.match(html, /£82.13/)
    assert.match(html, /href="\/blog\/kendal-street-kitchen"/)
    assert(html.indexOf('id="what-to-order"') < html.indexOf('id="meals"'))
    // With no dish to name, the visit's order answers in the card, credited, and is not said again below; the bill,
    // the date and the review link follow the meals.
    assert.equal(html.replace(/<script[\s\S]*?<\/script>/g, '').split('Our standouts were').length - 1, 1)
    assert(card(html).includes('Our standouts were')); assert(card(html).includes('Devon Makepeace'))
    assert(!card(html).includes(copy(locale, 'Decision.FirstDay.emptyState')))
    assert(html.indexOf('id="meals"') < html.indexOf('id="visit"'))
    // A place without stored coordinates (ULI Marylebone) still gets Directions, found from its place id.
    assert.match(html, /href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=Kendal%20Street%20Kitchen&amp;destination_place_id=public-venue"/)
    // The hero opens the venue in Makan; "+ Post a meal here" stays in the table-scan ask and in "Eaten here?".
    const words = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
    const hero = html.slice(html.indexOf('class="btns pk-visit"'), html.indexOf('class="pk-scan"'))
    assert(hero.includes(words.PlaceLink.open)); assert(!hero.includes(words.Places.postMeal))
    assert.equal(html.split(`+ ${words.Places.postMeal}`).length - 1, 2)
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
      const html = await draw(run, page)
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

  test(`${locale}: one card answers "What to order here" in every Maître d’ state, above the buttons and the meals`, async () => {
    const run = lane(locale); run.state.place = place('other-venue-abcdef')
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const show = async (maitred, over = {}) => {
      Object.assign(run.state, { maitred, place: { ...place('other-venue-abcdef'), ...over } }); run.nextRequest()
      const html = await draw(run, await route.default(props(locale, run.state.place.slug)))
      assert.equal((html.match(/id="what-to-order"/g) || []).length, 1)
      assert(html.indexOf('<h1') < html.indexOf('id="what-to-order"') && html.indexOf('id="what-to-order"') < html.indexOf('class="btns pk-visit"'))
      assert(card(html).includes(copy(locale, 'SharePages.whatToOrder')))
      // Taken off the page with the old seat card (22 Dec 2026): the outdated rule and its second store ask.
      for (const key of ['maitredEmptyBody', 'maitredEmptyHead', 'maitredExplain', 'maitredCta', 'since'])
        assert(!html.includes(copy(locale, `Places.${key}`).split('{')[0].trim()), key)
      assert.doesNotMatch(html, /pk-badge|pk-seat/)
      return { html, box: card(html) }
    }
    const thin = copy(locale, 'Decision.FirstDay.emptyState'), none = copy(locale, 'Places.noCrown'), first = copy(locale, 'Places.crownFirst')
    let { box } = await show({ status: 'vacant' })
    // Meals but no Maître d’: only "No one has the crown yet". "Whoever posts a meal here first" would contradict them.
    assert(box.includes(thin) && box.includes(none) && !box.includes(first))
    assert.match(box, new RegExp(`<a href="${locale === 'id' ? '/id' : ''}/maitre-d" aria-label="`))
    ;({ box } = await show({ status: 'vacant' }, { meals: [], publicMealCount: 0 }))
    assert(box.includes(thin) && box.includes(none) && box.includes(first))
    // The site cannot tell who holds the title: it says nothing about the crown.
    ;({ box } = await show({ status: 'unavailable' }, { meals: [], publicMealCount: 0 }))
    assert(box.includes(thin) && !box.includes(none) && !box.includes(first))
    for (const [status, key] of [['disabled', 'maitredDisabled'], ['unresolved', 'maitredUnresolved']]) {
      ;({ box } = await show({ status }))
      assert(box.includes(copy(locale, `Places.${key}`)) && !box.includes(none))
    }
    ;({ box } = await show({ status: 'held', venue: { notes: { always: '' } } }))
    assert(box.includes(copy(locale, 'Places.maitredNoNote')) && box.includes(copy(locale, 'Places.maitredRegular')) && !box.includes(none) && !box.includes(thin))
    assert.deepEqual(run.state.photoAsks, [], 'no dish, no photo lookup')
    const held = await show({ status: 'held', venue: { holderName: 'PRIVATE HOLDER', notes: { always: 'PUBLISHED USUAL', tip: 'A TIP' } } })
    assert(held.box.includes('PUBLISHED USUAL') && held.box.includes('A TIP') && held.box.includes(copy(locale, 'Places.maitredRegular')))
    assert(!held.box.includes(none) && !held.box.includes(copy(locale, 'Places.makanPick')))
    assert.equal((held.html.match(/PUBLISHED USUAL/g) || []).length, 1 + (held.html.match(/<script type="application\/ld\+json">.*?<\/script>/s)[0].match(/PUBLISHED USUAL/g) || []).length, 'one card on the page')
    assert.doesNotMatch(held.html, /PRIVATE HOLDER|href="\/blog\//)
  })

  test(`${locale}: the card carries a photo only of the dish it names; every other meal stays in the list`, async () => {
    const run = lane(locale); run.state.makanPick = { name: 'MAKAN DISH' }; run.state.maitred = { status: 'vacant' }
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const show = async (id, name = 'MAKAN DISH') => {
      Object.assign(run.state, { place: place('other-venue-abcdef'), dishMealId: id, makanPick: { name } }); run.nextRequest()
      return (await draw(run, await route.default(props(locale, run.state.place.slug)))).replace(SCAN_PHOTOS, '')
    }
    // No meal of that dish: no photo in the card, never the newest meal's, and both meals are listed.
    let html = await show(null)
    assert.doesNotMatch(card(html), /\/api\/photo|pk-photo/)
    assert.match(card(html), /class="mddish display"/)
    assert.equal((html.slice(html.indexOf('id="meals"')).match(/src="\/api\/photo\//g) || []).length, 2)
    // A long name keeps the card's normal size.
    assert.match(card(await show(null, 'Slow-roasted lamb shoulder with flatbread')), /class="mddish"/)
    // The second meal shows the dish: it leads the card, linked and credited, and leaves the list.
    html = await show('public-meal-2')
    assert.match(card(html), /<a class="pk-photo" href="\/meal\/public-meal-2"><img src="\/api\/photo\/public-meal-2\/720" alt="MAKAN DISH, Kendal Street Kitchen"/)
    assert.match(card(html), /@public_person/); assert.match(card(html), /class="mddish"/)
    assert.equal((html.match(/src="\/api\/photo\/public-meal-2\//g) || []).length, 1)
    assert.match(html, /src="\/api\/photo\/public-meal\/192"/)
    assert(run.state.photoAsks.every(dish => /MAKAN|lamb/.test(dish)))
  })

  test(`${locale}: a Makan pick is shown only where nobody holds the title, and stays out of search copy`, async () => {
    const run = lane(locale); run.state.place = place('other-venue-abcdef'); run.state.makanPick = { name: 'MAKAN DISH' }
    const route = run.load('app/[locale]/places/[slug]/page.tsx')
    for (const [status, listDown] of [['vacant'], ['disabled'], ['unresolved'], ['unavailable'], ['unavailable', true], ['held']]) {
      run.state.listDown = listDown
      run.state.maitred = status === 'held' ? { status, venue: { notes: { always: '' } } } : { status }
      run.nextRequest()
      const html = await draw(run, await route.default(props(locale, run.state.place.slug)))
      const shown = status !== 'held' && !listDown
      assert.equal((html.match(/MAKAN DISH/g) || []).length, shown ? 1 : 0, status)
      assert.equal(card(html).includes(copy(locale, 'Places.makanPick')), shown, status)
      if (!shown) continue
      assert(!html.includes(copy(locale, 'Decision.FirstDay.emptyState')))
      // No Maître d’ list record reads as `unavailable`; a pick is never shown where someone holds the title.
      assert.equal(card(html).includes(copy(locale, 'Places.noCrown')), status === 'vacant' || status === 'unavailable', status)
      assert(!html.includes(copy(locale, 'Places.crownFirst')))
      assert.doesNotMatch(JSON.stringify(await route.generateMetadata(props(locale, run.state.place.slug))), /MAKAN DISH/)
    }
  })

  // Devon, 22 Dec 2026: photos first, and "what to order here from the maitre d or from makan. those are the two entry points".
  test(`${locale}: a table scan shows the dish, two of the diners' photos and the app, the same from the Maître d’ or from Makan`, async () => {
    const words = copy(locale, 'Places'), run = lane(locale), route = run.load('app/[locale]/places/[slug]/page.tsx')
    const meal = (n, caption) => ({ ...place().meals[0], id: `scan-meal-${n}`, caption })
    const three = [meal(1, 'Date cake'), meal(2, 'Carpaccio'), meal(3, 'pork laksa!')]
    const show = async (maitred, pick, meals, over = {}) => {
      Object.assign(run.state, { maitred, makanPick: pick ? { name: pick } : null, dishMealId: null, place: { ...place('other-venue-abcdef'), meals, publicMealCount: meals.length }, ...over }); run.nextRequest()
      const html = await draw(run, await route.default(props(locale, 'other-venue-abcdef')))
      const scan = html.slice(html.indexOf('class="pk-scan"'), html.indexOf('class="pk-own"'))
      return { html, scan, photos: [...scan.matchAll(/api\/photo\/(scan-meal-\d)/g)].map(m => m[1]) }
    }
    const held = { status: 'held', venue: { notes: { always: 'Pork Laksa' } } }
    for (const [maitred, pick] of [[held, null], [{ status: 'vacant' }, 'Pork Laksa']]) {
      const full = await show(maitred, pick, three)
      assert.deepEqual(full.photos, ['scan-meal-3', 'scan-meal-1'], 'the dish leads')
      assert(full.scan.indexOf('scan-meal-1') < full.scan.indexOf(words.scanKeepHead) && full.scan.indexOf(words.scanKeepHead) < full.scan.indexOf(words.scanGet))
      assert(!full.scan.includes(words.postMeal))
      assert(full.html.indexOf('pk-scan-ask') > full.html.indexOf('id="meals"'), 'the ask to post follows the list')
      assert.equal((full.html.match(/class="pk-scan-shown"/g) || []).length, 2); assert.doesNotMatch(full.html, /data-scan-empty/)
      // The card's own photo leads too, though it is not in the list.
      const linked = await show(maitred, pick, three, { dishMealId: 'scan-meal-2' })
      assert.deepEqual(linked.photos, ['scan-meal-2', 'scan-meal-1']); assert.equal((linked.html.match(/class="pk-scan-shown"/g) || []).length, 1)
      assert.match((await show(maitred, pick, three.slice(0, 2))).html, /data-scan-empty/)
      assert.match((await show(maitred, pick, three.slice(0, 1))).scan, /pk-scan-ph one/)
      const bare = await show(maitred, pick, [])
      assert.deepEqual(bare.photos, []); assert(bare.scan.includes(words.scanGet))
    }
    // No dish from either: the photos, then the ask to post, once.
    const none = await show({ status: 'vacant' }, null, three)
    assert.deepEqual(none.photos, ['scan-meal-1', 'scan-meal-2'])
    assert(none.scan.includes(words.scanOpenHead) && none.scan.includes(words.postMeal) && !none.scan.includes(words.scanGet)); assert.doesNotMatch(none.html, /pk-scan-ask/)
  })

  test(`${locale}: removed venues disappear on the next request and old slugs redirect before rendering advice`, async () => {
    const run = lane(locale); run.state.place = place(); const route = run.load('app/[locale]/places/[slug]/page.tsx')
    await route.default(props(locale, run.state.place.slug))
    run.state.place = null; run.nextRequest()
    assert.deepEqual(Object.keys(await route.generateMetadata(props(locale, 'kendal-street-kitchen-f7d46b'))), [])
    await assert.rejects(route.default(props(locale, 'kendal-street-kitchen-f7d46b')), /NOT_FOUND/)
    run.state.place = place('new-name-f7d46b'); run.nextRequest()
    await assert.rejects(route.default(props(locale, 'kendal-street-kitchen-f7d46b')), /REDIRECT:/)
    const html = await draw(run, await route.default(props(locale, 'new-name-f7d46b')))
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
    run.state.row = row; run.nextRequest(); const html = await draw(run, await route.default(props('en', run.state.place.slug)))
    assert(html.indexOf('id="meals"') < html.indexOf('pk-stand"'))
    assert.match(html, row.rank ? /#2 in the Eat or Yeet standings/ : /2\/10/)
  }
})

test('each meal is listed once, and a place with no other meal has no empty list', async () => {
  const run = lane(); run.state.place = place('other-venue-abcdef'); const route = run.load('app/[locale]/places/[slug]/page.tsx')
  let html = (await draw(run, await route.default(props('en', run.state.place.slug)))).replace(SCAN_PHOTOS, '')
  // Website photo protection (Devon, 2 Dec 2026): photos are addressed by meal id; a meal's file address is nowhere in the page.
  assert.equal((html.match(/src="\/api\/photo\/public-meal\/\d+"/g) || []).length, 1)
  assert.match(html, /src="\/api\/photo\/public-meal\/192"/); assert.match(html, /src="\/api\/photo\/public-meal-2\/192"/)
  assert.doesNotMatch(html, /public(-2)?\.jpg/)
  assert(html.indexOf('SECOND CAPTION') > html.indexOf('id="meals"'))
  // Funnel (Devon, 18 Dec 2026): the hero asks the diner to post (StoreButtons, stubbed here) in place of the See the
  // meals jump link, and gives the owner one line to claim.
  assert.doesNotMatch(html, /href="#meals"/)
  assert.match(html, /class="pk-own"[^>]*>Is this your place\? <a href="\/claim\/other-venue-abcdef">Claim this place<\/a>/)
  Object.assign(run.state, { place: { ...place('other-venue-abcdef'), meals: place().meals.slice(0, 1) }, dishMealId: 'public-meal', makanPick: { name: 'MAKAN DISH' }, maitred: { status: 'vacant' } }); run.nextRequest()
  html = await draw(run, await route.default(props('en', run.state.place.slug)))
  assert.match(card(html), /\/api\/photo\/public-meal\/720/)
  assert.doesNotMatch(html, /id="meals"|href="#meals"/)
})

test('a branch after a pipe or dash is set as its own line, never a stray "|" in the heading', async () => {
  for (const [name, main, area] of [['The Hart | Marylebone', 'The Hart', 'Marylebone'], ['Roti King - Euston', 'Roti King', 'Euston'],
    ['Sushi Bar | Shop 3, Level 2, Grand Indonesia Mall', 'Sushi Bar', 'Shop 3, Level 2, Grand Indonesia Mall'], ['Sate Bar | Seminyak | Bali', 'Sate Bar', 'Seminyak, Bali']]) {
    const run = lane(); run.state.place = { ...place('other-venue-abcdef'), name }; const route = run.load('app/[locale]/places/[slug]/page.tsx')
    const html = await draw(run, await route.default(props('en', run.state.place.slug)))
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
    const html = await draw(run, await run.load('app/[locale]/places/[slug]/page.tsx').default(props(locale, run.state.place.slug)))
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
    return draw(run, body)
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
    const html = await draw(run, await route.default(props('en', run.state.place.slug)))
    assert.doesNotMatch(html.match(/<h1[^>]*>(.*?)<\/h1>/s)[1], /pk-area|\|/)
  }
})

// Website photo protection (Devon, 2 Dec 2026, option A, "A: sixth tile"): where the six photos stop, the list's last
// row says how many more public meals the place has and opens the app. Its words are existing site copy.
test('the list ends with the app row: the number of meals not shown, in English and Bahasa, and only when there are more', async () => {
  const run = lane(); run.state.place = place('other-venue-abcdef'); let route = run.load('app/[locale]/places/[slug]/page.tsx')
  let html = await draw(run, await route.default(props('en', run.state.place.slug)))
  // 9 public meals, 2 shown here: 7 more.
  assert.match(html, /<li class="pk-more"[^>]*><a href="\/app" aria-label="Get the app, 9 meals on Makan"><span class="pk-more-n" aria-hidden="true">\+7<\/span><span><b>Get the app<\/b><small>9 meals on Makan<\/small><\/span><\/a><\/li><\/ul>/)
  assert.equal((html.match(/pk-more"/g) || []).length, 1)
  // Every public meal is already on the page: no tile. A one-meal place lists that meal and counts the rest.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 2 }; run.nextRequest()
  assert.doesNotMatch(await draw(run, await route.default(props('en', run.state.place.slug))), /pk-more/)
  run.state.place = { ...place('other-venue-abcdef'), meals: place().meals.slice(0, 1) }; run.nextRequest()
  assert.match(await draw(run, await route.default(props('en', run.state.place.slug))), /\+8<\/span>/)
  // A count from before the cap that is lower than the meals listed never shows a negative number.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 1 }; run.nextRequest()
  assert.doesNotMatch(await draw(run, await route.default(props('en', run.state.place.slug))), /pk-more/)
  // A long number takes the smaller size so it stays inside the tile.
  run.state.place = { ...place('other-venue-abcdef'), publicMealCount: 1236 }; run.nextRequest()
  assert.match(await draw(run, await route.default(props('en', run.state.place.slug))), /<span class="pk-more-n long" aria-hidden="true">\+1,234<\/span>/)
  const bahasa = lane('id'); bahasa.state.place = place('other-venue-abcdef'); route = bahasa.load('app/[locale]/places/[slug]/page.tsx')
  html = await draw(bahasa, await route.default(props('id', bahasa.state.place.slug)))
  assert.match(html, /<a href="\/id\/app" aria-label="Unduh aplikasinya, 9 makanan di Makan"><span class="pk-more-n" aria-hidden="true">\+7<\/span><span><b>Unduh aplikasinya<\/b><small>9 makanan di Makan<\/small><\/span><\/a>/)
})
