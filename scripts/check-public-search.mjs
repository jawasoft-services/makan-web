// Run against a local production-mode fixture server. Never crawl the live restaurant directory here.
// node scripts/check-public-search.mjs http://localhost:3000
import assert from 'node:assert/strict'

const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/, 'Expected a localhost fixture server')
const site = 'https://www.makanofficial.com'
const agents = ['OAI-SearchBot', 'ChatGPT-User']
const read = async (path, agent = agents[0]) => {
  const response = await fetch(origin + path, { redirect: 'manual', headers: { 'User-Agent': agent } })
  assert.equal(response.status, 200, agent + ' ' + path)
  assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', /noindex|nosnippet|\bnone\b/i, path)
  return response.text()
}

const robots = await read('/robots.txt')
for (const agent of agents) {
  const group = robots.split(/\n\s*\n/).find(block => block.startsWith('User-Agent: ' + agent + '\n'))
  assert(group?.includes('Disallow: /api/photo/') && group.includes('Disallow: /api/thumb'))
  assert.doesNotMatch(group, /^Disallow: \/$/m)
}
assert.match(robots, /^User-Agent: GPTBot\nDisallow: \/$/m)
const map = await read('/sitemap.xml')
const urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]))
const paths = new Set(urls.map(u => u.pathname))
assert.equal(paths.size, urls.length, 'Duplicate sitemap paths')
for (const path of ['/', '/id', '/blog', '/maitre-d', '/id/maitre-d', '/places/fixture-cafe-f10002', '/partner/bali',
  '/support', '/id/support', '/account-deletion', '/data-deletion', '/id/data-deletion', '/id/account-deletion']) {
  assert(paths.has(path), 'Missing fixture URL ' + path)
}
const guide = await read('/llms.txt')
for (const [, url] of guide.matchAll(/\]\((https:\/\/www\.makanofficial\.com[^)]*)\)/g)) {
  const { pathname } = new URL(url)
  assert(pathname === '/sitemap.xml' || paths.has(pathname), 'Unknown public link ' + pathname)
}

const pages = []
for (const { origin: canonicalSite, pathname: path, href } of urls) {
  assert.equal(canonicalSite, site)
  const route = path.replace(/^\/id(?=\/|$)/, '') || '/'
  assert.doesNotMatch(route, /^\/(?:api|invites?|meal|claim|p|taste|dev-preview|app|verified|auth-action)(?:\/|$)/)
  const lang = path === route ? 'en' : 'id'
  const pair = await Promise.all(agents.map(async agent => {
    const html = await read(path, agent)
    assert.doesNotMatch(html, /<meta name="robots"[^>]*(?:noindex|nosnippet|\bnone\b)/i, path)
    assert.match(html, /<title>[^<]+<\/title>/, path)
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
    assert(description, 'Missing description ' + path)
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.equal(new URL(canonical).href, href, 'Canonical mismatch ' + path)
    const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(([, source]) => { const node = JSON.parse(source); return node['@graph'] ?? [node] })
      .map(node => node['@type'] === 'Restaurant' ? node.subjectOf : node)
    const page = nodes.find(node => node && /Page$/.test(node['@type']) && node.url && new URL(node.url).href === href)
    assert(page?.name && page['@id'], 'Missing page identity ' + path)
    assert.equal(page.inLanguage.split('-')[0], lang, path)
    assert.equal(page.isPartOf['@id'], site + '/#website', path)
    assert.equal(page.publisher['@id'], site + '/#organization', path)
    if (route === '/maitre-d' || route === '/support' || route.startsWith('/partner')) {
      const questions = route === '/support' ? page.mainEntity : page.hasPart
      assert.equal(questions.length, route === '/support' ? 7 : route === '/maitre-d' ? 3 : 6)
      for (const q of questions) assert(q.name && q.acceptedAnswer.text)
    }
    return { canonical, description, page }
  }))
  assert.deepEqual(pair[0], pair[1], 'Inconsistent search content ' + path)
  pages.push({ path, lang, type: pair[0].page['@type'] })
}
console.log(JSON.stringify({ agents, urlCount: pages.length, pageRequests: pages.length * agents.length, pages }, null, 2))
