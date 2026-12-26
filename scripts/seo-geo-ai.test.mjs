import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Devon, 29 Nov 2026: the SEO / AI-search batch. Every page describes Makan with the same entity facts,
// the AI search crawlers are named and allowed, llms.txt says no more than /press, the sitemap carries
// only real modification dates, and illustrative homepage numbers stay out of snippets.
const require = createRequire(import.meta.url)
const cityPagesLib = () => load('lib/city-pages.ts', { '@/lib/slug': load('lib/slug.ts', { 'node:crypto': require('node:crypto') }) })
function load(path, dependencies, globals = {}) {
  const exports = {}
  vm.runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, URL, Intl, ...globals, require(name) {
      if (name in dependencies) return dependencies[name]
      if (name === 'react/jsx-runtime') return require(name)
      throw new Error(`Unexpected dependency in ${path}: ${name}`)
    },
  })
  return exports
}

const SITE = 'https://www.makanofficial.com'
const english = JSON.parse(readFileSync('messages/en.json', 'utf8'))
const indonesian = JSON.parse(readFileSync('messages/id.json', 'utf8'))
const messages = { '@/messages/en.json': { default: english }, '@/messages/id.json': { default: indonesian } }
const links = { APP_STORE_URL: 'https://apps.apple.com/app/id6756131450', GOOGLE_PLAY_URL: 'https://play.google.com/store/apps/details?id=com.makanofficial.makanapp' }
const press = load('lib/press.ts', { '@/lib/links': links })
const support = { SUPPORT_EMAIL: 'support@makanofficial.com' }
const metadata = load('lib/site-metadata.ts', {})
const safe = { '@/lib/safe-json-ld': { safeJsonLd: JSON.stringify } }
const entity = load('lib/entity-schema.ts', { ...messages, '@/lib/links': links, '@/lib/press': press, '@/lib/support': support, '@/lib/site-metadata': metadata })
const pressCopy = load('components/press/press-copy.ts', {})
const graphOf = element => JSON.parse(element.props.dangerouslySetInnerHTML.__html)['@graph']
const byId = (graph, id) => graph.filter(node => node['@id'] === id)

const review = {
  slug: 'one', h1: 'One review', metaDescription: 'A first-hand meal story.', datePublished: '2026-11-01', dateModified: '2026-11-02', name: 'One',
  author: { name: 'Devon Makepeace', role: 'Founder', url: `${SITE}/story` }, faq: [], meals: [],
  restaurant: { name: 'One', makanSlug: 'one-abc123', cuisine: [], priceRange: '££', telephone: '', url: '', sameAs: [], street: '1 Road', locality: 'London', region: '', postalCode: '', country: 'GB' },
}

test('every page that describes Makan uses one identical organization node, with facts from /press only', () => {
  const site = graphOf(load('components/SiteSchema.tsx', { '@/lib/entity-schema': entity, ...safe }).default({ locale: 'en' }))
  const siteId = graphOf(load('components/SiteSchema.tsx', { '@/lib/entity-schema': entity, ...safe }).default({ locale: 'id' }))
  const pressSchema = graphOf(load('components/press/PressSchema.tsx', { '@/lib/press': press, '@/lib/entity-schema': entity, ...safe, './press-copy': pressCopy }).default({ locale: 'en' }))
  const blogPost = load('components/blog/ReviewSchema.tsx', { '@/lib/entity-schema': entity, ...safe }).ReviewSchema({ review }).props.dangerouslySetInnerHTML.__html
  const blogGraph = JSON.parse(blogPost)['@graph']
  const organizations = [site, pressSchema, blogGraph].map(graph => byId(graph, `${SITE}/#organization`))
  for (const found of organizations) assert.equal(found.length, 1, 'each page defines the organization exactly once')
  for (const [found] of organizations) assert.deepEqual(found, organizations[0][0])
  // The Indonesian page describes the same entity: same URL and identity, only its description is in Bahasa.
  const [idOrg] = byId(siteId, `${SITE}/#organization`)
  assert.deepEqual({ ...idOrg, description: null }, { ...organizations[0][0], description: null })
  assert.equal(idOrg.description, indonesian.Redesign.intro)

  const org = organizations[0][0]
  assert.equal(org.url, SITE)
  assert.equal(org.legalName, press.COMPANY.legalName)
  assert.equal(org.identifier.value, press.COMPANY.registration)
  assert.equal(org.address.addressCountry, 'GB')
  assert.equal(JSON.stringify(org.sameAs), JSON.stringify([
    'https://www.instagram.com/makanappofficial/', 'https://www.instagram.com/makanappofficial.id/',
    'https://x.com/app_makan', 'https://www.tiktok.com/@makan.app', 'https://www.linkedin.com/company/makanofficial',
  ]))
  assert.match(org.logo.url, /\.png$/, 'a raster logo, as Google asks for')
  // The blog's author is still the shared founder node, with the article's author link.
  assert.equal(byId(blogGraph, `${SITE}/#founder`)[0].url, `${SITE}/story`)
})

test('the app node names both stores and never carries a rating, a review count, a user number or an award', () => {
  for (const locale of ['en', 'id']) {
    const graph = entity.siteGraphNodes(locale)
    const app = graph.find(node => node['@type'] === 'MobileApplication')
    assert.equal(JSON.stringify(app.downloadUrl), JSON.stringify([links.APP_STORE_URL, links.GOOGLE_PLAY_URL]))
    assert.equal(app.operatingSystem, 'iOS, Android')
    assert.equal(app.offers.price, '0')
    const json = JSON.stringify(graph)
    for (const key of ['aggregateRating', 'reviewCount', 'ratingValue', 'award', 'numberOfEmployees', 'interactionStatistic', 'userInteractionCount']) {
      assert(!json.includes(`"${key}"`), `${key} must never appear in the entity graph`)
    }
  }
})

test('the blog index is a Blog that lists every post and points at the shared organization and founder', () => {
  const page = readFileSync('app/[locale]/blog/page.tsx', 'utf8')
  assert.match(page, /"@type": "Blog"/)
  assert.match(page, /publisher: \{ "@id": ORGANIZATION_ID \}/)
  assert.match(page, /blogPost: reviews\.map/)
})

// Website photo protection (Devon, 2 Dec 2026, "Build as proposed"): training crawlers are refused, search and answer
// crawlers keep the pages, and no crawler is invited to the photo routes. Replaces the 29 Nov allow-all rule.
test('robots.txt refuses AI training crawlers, keeps search and answer crawlers, and keeps every crawler off the photo routes', () => {
  const robots = load('app/robots.ts', {})
  const result = robots.default()
  const groupOf = agent => result.rules.filter(rule => rule.userAgent === agent)
  const TRAINING = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot']
  const ANSWER = ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'Bingbot', 'Googlebot']
  const PREVIEW = ['facebookexternalhit', 'Facebot', 'Twitterbot', 'LinkedInBot', 'WhatsApp', 'Slackbot', 'TelegramBot', 'Discordbot', 'SkypeUriPreview', 'Pinterestbot', 'redditbot']
  assert.equal(JSON.stringify(robots.AI_TRAINING_CRAWLERS), JSON.stringify(TRAINING))
  assert.equal(JSON.stringify(robots.ANSWER_CRAWLERS), JSON.stringify(ANSWER))
  assert.equal(JSON.stringify(robots.PREVIEW_FETCHERS), JSON.stringify(PREVIEW))
  for (const agent of TRAINING) {
    const [rule, ...more] = groupOf(agent)
    assert.equal(more.length, 0, `${agent} has one group`)
    assert.equal(rule.disallow, '/', `${agent} is refused the whole site`); assert.equal(rule.allow, undefined, `${agent} is allowed nothing`)
  }
  // A crawler obeys only the group that names it, so each named group must carry the photo rule itself.
  for (const agent of ['*', ...ANSWER]) {
    const [rule, ...more] = groupOf(agent)
    assert.equal(more.length, 0, `${agent} has one group`)
    // No Allow line: everything not disallowed is allowed, and a first-match crawler cannot read "Allow: /" as covering the photos.
    assert.equal(rule.allow, undefined, `${agent} keeps the pages by default`)
    assert.equal(JSON.stringify(rule.disallow), JSON.stringify(['/api/photo/', '/api/thumb']), `${agent} is kept off the photo routes, and off nothing else`)
  }
  // Link-preview fetchers draw the picture when a Makan link is shared; that picture is a photo route address.
  for (const agent of PREVIEW) {
    const [rule, ...more] = groupOf(agent)
    assert.equal(more.length, 0, `${agent} has one group`)
    assert.equal(rule.allow, '/'); assert.equal(rule.disallow, undefined, `${agent} may fetch a preview picture`)
  }
  assert.equal(result.rules.length, 1 + TRAINING.length + ANSWER.length + PREVIEW.length, 'no other group')
  assert.equal(result.sitemap, `${SITE}/sitemap.xml`)
})

test('llms.txt states the /press facts in their approved words, links both stores and the Bahasa pages, and nothing more', async () => {
  const llms = load('app/llms.txt/route.ts', { ...messages, '@/lib/press': press, '@/lib/links': links, '@/lib/support': support,
    '@/components/press/press-copy': pressCopy, '@/components/switch/switch-copy': load('components/switch/switch-copy.ts', { '@/lib/support': support }),
    '@/lib/reviews': { getAllReviews: () => [{ slug: 'one', restaurant: { name: 'One' }, metaDescription: 'A first-hand meal story.' }] },
  }, { Response })
  const text = await llms.GET().text()
  const facts = pressCopy.pressCopy.en.facts
  assert(text.includes(`- ${facts.platform}: ${facts.platformValue.replace('{ios}', press.PRESS_FACTS.iosMinimum).replace('{android}', press.PRESS_FACTS.androidMinimum)}`))
  assert(text.includes(`registered in England and Wales, no. ${press.COMPANY.registration}`))
  assert(text.includes(links.GOOGLE_PLAY_URL) && text.includes(links.APP_STORE_URL))
  const paired = ['maitre-d', 'places', 'standings', 'press', 'partner', 'story', 'manifesto', 'support', 'contact', 'privacy-policy', 'data-deletion', 'account-deletion', 'zomato-indonesia']
  for (const path of ['/', '/id', '/blog', '/blog/one', '/partner/bali', '/beli-alternative', '/letterboxd-for-food', '/tos', '/sitemap.xml', ...paired.flatMap(p => ['/' + p, '/id/' + p])]) {
    assert(text.includes(`(${SITE}${path})`), path)
  }
  assert.doesNotMatch(text, /\/(?:invite|claim|api|meal|dev-preview)\//)
  assert.doesNotMatch(text, /\{\w+\}/, 'every placeholder is filled')
  // No live counts, ratings or version numbers: they go stale in a cached text file.
  assert.doesNotMatch(text, /stars|rating|reviews? from|\d+\.\d+\.\d+|meals saved/i)
})

test('the sitemap lists /story in both languages and dates standings by their real computation time only', async () => {
  class SourceDate extends Date { constructor(...args) { assert(args.length, 'Sitemap must not manufacture a current update date'); super(...args) } }
  const computedAt = '2026-11-28T09:00:00.000Z'
  const sitemap = load('app/sitemap.ts', {
    '@/lib/searchable-places': { searchablePlaces: async places => places },
    '@/lib/city-pages': cityPagesLib(),
    '@/lib/area-directory': { getAreaPages: async () => [] },
    '@/lib/reviews': { getAllReviews: () => [] },
    '@/lib/place-directory': { getPlaceIndex: async () => [{ placeId: 'p', slug: 'place-abc', indexable: true }] },
    '@/lib/eat-standings': { getEatStandings: async () => ({ all: [], cities: [{ slug: 'jakarta' }], computedAt }) },
  }, { Date: SourceDate }).default
  const entries = await sitemap()
  const at = url => entries.find(entry => entry.url === `${SITE}${url}`)
  assert(at('/story') && at('/id/story'))
  assert.equal(at('/story').alternates.languages.id, `${SITE}/id/story`)
  assert(at('/zomato-indonesia') && at('/id/zomato-indonesia') && at('/beli-alternative') && at('/letterboxd-for-food'))
  assert(!at('/id/beli-alternative') && !at('/id/letterboxd-for-food'), 'English only')
  for (const url of ['/standings', '/id/standings', '/standings/jakarta', '/id/standings/jakarta']) assert.equal(at(url).lastModified.toISOString(), computedAt)
  // A place has no per-place change date in the index, so it gets none rather than a made-up one.
  assert.equal(at('/places/place-abc').lastModified, undefined)
  const noDate = load('app/sitemap.ts', {
    '@/lib/searchable-places': { searchablePlaces: async places => places },
    '@/lib/city-pages': cityPagesLib(),
    '@/lib/area-directory': { getAreaPages: async () => [] },
    '@/lib/reviews': { getAllReviews: () => [] }, '@/lib/place-directory': { getPlaceIndex: async () => [] },
    '@/lib/eat-standings': { getEatStandings: async () => ({ all: [], cities: [], computedAt: '' }) },
  }, { Date: SourceDate }).default
  assert.equal((await noDate()).find(entry => entry.url === `${SITE}/standings`).lastModified, undefined)
})

test('restaurant schema uses ISO country codes, and leaves a name it cannot map unchanged', () => {
  const { countryCode } = load('lib/country-code.ts', {})
  assert.equal(countryCode('Indonesia'), 'ID')
  assert.equal(countryCode('United Kingdom'), 'GB')
  assert.equal(countryCode('UK'), 'GB')
  assert.equal(countryCode('USA'), 'US')
  assert.equal(countryCode('UAE'), 'AE')
  assert.equal(countryCode('Malta'), 'MT')
  assert.equal(countryCode('GB'), 'GB')
  assert.equal(countryCode('Atlantis'), 'Atlantis')
  for (const file of ['app/[locale]/places/[slug]/page.tsx', 'app/[locale]/standings/page.tsx', 'app/[locale]/standings/[city]/page.tsx']) {
    assert.match(readFileSync(file, 'utf8'), /addressCountry: countryCode\(/, file)
  }
})

test('an unprefixed address varies by language for caches; Vary keeps what it already listed', () => {
  const proxy = readFileSync('proxy.ts', 'utf8')
  const helper = load('lib/vary-language.ts', {}).varyOnLanguage
  const response = new Response(null, { headers: { Vary: 'rsc, Accept-Encoding' } })
  helper(response)
  assert.equal(response.headers.get('Vary'), 'rsc, Accept-Encoding, Accept-Language, Cookie')
  helper(response)
  assert.equal(response.headers.get('Vary'), 'rsc, Accept-Encoding, Accept-Language, Cookie', 'no duplicates')
  assert.match(proxy, /if \(!hasIndonesianPrefix\(pathname\)\) varyOnLanguage\(response\)/)
})

test('the homepage keeps its made-up star rating and sample regulars out of search snippets and AI answers', () => {
  const home = readFileSync('components/agr/AgrHome.tsx', 'utf8')
  assert.match(home, /<p className="side l layer" data-nosnippet="">\{t\('c2\.sideL'\)\}<\/p>/)
  assert.match(home, /<div className="regcard" id="regcard" data-nosnippet="">/)
})


for (const locale of ['en', 'id']) test(`${locale}: public page markup uses canonical URLs and only supplied content`, () => {
  const SiteSchema = load('components/SiteSchema.tsx', { '@/lib/entity-schema': entity, ...safe }).default
  const node = page => graphOf(SiteSchema({ locale, page })).at(-1)
  const base = SITE + (locale === 'id' ? '/id' : '')
  const home = node({ path: '', name: 'Makan' })
  assert.equal(home['@id'], locale === 'id' ? base : base + '/')
  assert.equal(home.url, home['@id'])
  assert.equal(home.isPartOf['@id'], SITE + '/#website')
  assert.equal(home.publisher['@id'], SITE + '/#organization')
  assert.equal(home.inLanguage, locale)
  assert(!home.mainEntity && !home.hasPart && !home.author && !home.dateModified)
  const story = node({ path: '/story', name: 'Story', byFounder: true })
  assert.equal(story.author['@id'], SITE + '/#founder')
  const questions = [{ q: 'A question', a: 'The visible answer' }]
  const support = node({ path: '/support', type: 'FAQPage', name: 'Support', questions })
  assert.equal(support.url, base + '/support')
  assert.equal(support.mainEntity[0].acceptedAnswer.text, questions[0].a)
  const partner = node({ path: '/partner', name: 'Partner', questions })
  assert.deepEqual(partner.hasPart, support.mainEntity)
  const places = node({ path: '/places', type: 'CollectionPage', name: 'Places', cities: [{ city: 'London', slug: 'london' }] })
  assert.equal(places.mainEntity.itemListElement[0].url, base + '/places/city/london')
  assert.equal(places.mainEntity.numberOfItems, 1)
})

// Devon, 24 Dec 2026 ("Build step 1").
test('the home page names the app in search results, while a shared link keeps the headline', async () => {
  const say = { en: 'Makan app: know what’s worth ordering', id: 'Aplikasi Makan: tahu apa yang layak dipesan' }
  const file = { en: english, id: indonesian }
  const source = readFileSync('app/[locale]/page.tsx', 'utf8')
  const parts = Object.fromEntries([...source.matchAll(/from "([^"]+)"/g)].map(([, name]) => [name, {}]))
  const home = load('app/[locale]/page.tsx', { ...parts, '@/lib/decision-home': { DECISION_HOME: true }, '@/lib/site-metadata': metadata,
    'next-intl/server': { getTranslations: async ({ locale, namespace }) => key => namespace.split('.').reduce((o, k) => o[k], file[locale])[key] } })
  for (const locale of ['en', 'id']) {
    const meta = await home.generateMetadata({ params: Promise.resolve({ locale }) })
    assert.equal(meta.title, say[locale])
    for (const card of [meta.openGraph, meta.twitter]) assert.equal(card.title, file[locale].Decision.Metadata.title)
  }
})

test('the photo strip on a review counts the meals it shows', () => {
  const { renderToStaticMarkup } = require('react-dom/server')
  const { MealGallery } = load('components/blog/MealGallery.tsx', { react: require('react'), 'framer-motion': { useReducedMotion: () => false },
    '@/components/StaticPicture': { default: () => null }, './MealGallery.module.css': { default: {} } })
  const meals = count => Array.from({ length: count }, (_, i) => ({ caption: `Meal ${i}`, alt: 'A meal', photo: `/blog/x/${i}.webp` }))
  for (const [count, word] of [[1, 'one'], [2, 'two'], [3, 'three']])
    assert.ok(renderToStaticMarkup(MealGalleryElement(MealGallery, meals(count))).includes(`The ${word} I logged on Makan that night`))
})
const MealGalleryElement = (Gallery, meals) => require('react').createElement(Gallery, { meals })
