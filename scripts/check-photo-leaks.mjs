#!/usr/bin/env node
// Website photo protection (Devon, 2 Dec 2026): checks a running copy of the site for leaked photo addresses.
//
//   node scripts/check-photo-leaks.mjs http://localhost:3491
//
// Run it against the fixture lane (MAKAN_WEBSITE_FIXTURES=1 build + start; docs/website-fixtures.md). For every
// page below it fetches the HTML and the RSC payload and fails if either contains a Firebase Storage address or a
// download token. It then checks that a restaurant page names six meals at most, that every photo address on the
// pages answers as a resized image with the photo headers, and that robots.txt keeps crawlers off the photo routes.
// Fixture data holds no Storage address, so this proves the rendered pages add none; the lookups that do handle
// Storage addresses are covered with seeded data in scripts/photo-route.test.mjs and the page tests.

const base = (process.argv[2] ?? '').replace(/\/$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(base)) {
  console.error('Usage: node scripts/check-photo-leaks.mjs http://localhost:<port>   (a local fixture server only)')
  process.exit(2)
}

const PLACE = '/places/kendal-street-kitchen-f10001'
const PAGES = ['/', '/id', PLACE, `/id${PLACE}`, '/places/fixture-cafe-f10002', '/meal/fixture-public-meal',
  '/places', '/standings', '/standings/london', '/partner', '/id/partner', '/p/fixture_kendal_0001', '/p/fixture_kendal_0001/d_00000000000000000001',
  `/taste/fixtureTaste/${'f'.repeat(43)}`]
const LEAK = /firebasestorage\.googleapis\.com|firebasestorage\.app|[?&]token=|alt=media/i
const failures = []
const fail = (message) => { failures.push(message); console.error(`FAIL  ${message}`) }
const photoAddresses = new Set()

for (const page of PAGES) {
  for (const [kind, headers] of [['HTML', {}], ['RSC', { RSC: '1' }]]) {
    // An RSC request is first sent to its own cache-busted address (?_rsc); the page itself must answer at once.
    const response = await fetch(`${base}${page}`, { headers, redirect: kind === 'RSC' ? 'follow' : 'manual' })
    if (response.status !== 200) { fail(`${kind} ${page}: status ${response.status}`); continue }
    if (kind === 'RSC' && !(response.headers.get('content-type') ?? '').startsWith('text/x-component')) { fail(`RSC ${page}: not an RSC payload`); continue }
    const body = await response.text()
    const leak = LEAK.exec(body)
    if (leak) fail(`${kind} ${page}: contains "${body.slice(Math.max(0, leak.index - 40), leak.index + 60).replace(/\s+/g, ' ')}"`)
    const found = body.match(/\/api\/photo\/[A-Za-z0-9_\-/.%]+/g) ?? []
    for (const address of found) photoAddresses.add(address.replace(/\\+$/, ''))
    if (body.includes('/api/thumb')) fail(`${kind} ${page}: still links /api/thumb`)
    console.log(`ok    ${kind.padEnd(4)} ${page}  (${body.length} bytes, ${new Set(found).size} photo addresses, no Storage address or token)`)
    if (page.endsWith(PLACE)) {
      const meals = new Set(found.map((address) => /^\/api\/photo\/([^/x][^/]*|x[^/]+)\//.exec(address)?.[1]).filter(Boolean))
      if (meals.size > 6) fail(`${kind} ${page}: names ${meals.size} meals; a restaurant page shows six at most`)
      if (kind === 'HTML') {
        const jsonLd = [...body.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1]).join('\n')
        if (LEAK.test(jsonLd)) fail(`JSON-LD ${page}: contains a Storage address`)
        if (!/"image":\[[^\]]*\/api\/photo\//.test(jsonLd)) fail(`JSON-LD ${page}: image does not use the photo route`)
        else console.log(`ok    JSON-LD ${page}  (image uses /api/photo only)`)
      }
    }
  }
}

// The meal page's preview picture and its robots tag.
{
  const html = await (await fetch(`${base}/meal/fixture-public-meal`)).text()
  const og = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
  const twitter = /<meta name="twitter:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
  if (!/\/api\/photo\/fixture-public-meal\/720\.jpg$/.test(og) || og !== twitter) fail(`meal page: og:image "${og}", twitter:image "${twitter}"`)
  else console.log(`ok    meal page og:image and twitter:image: ${og}`)
  if (!/<meta name="robots" content="noindex/.test(html)) fail('meal page: no robots noindex')
  else console.log('ok    meal page: robots noindex')
  photoAddresses.add('/api/photo/fixture-public-meal/720.jpg')
}

for (const address of [...photoAddresses].sort()) {
  const response = await fetch(`${base}${address}`, { redirect: 'manual' })
  const type = response.headers.get('content-type') ?? ''
  const jpeg = address.endsWith('.jpg')
  const problems = [
    response.status !== 200 && `status ${response.status}`,
    type !== (jpeg ? 'image/jpeg' : 'image/webp') && `type ${type}`,
    response.headers.get('x-robots-tag') !== 'noindex' && 'no X-Robots-Tag: noindex',
    response.headers.get('location') && 'a Location header',
    !/max-age=86400/.test(response.headers.get('cache-control') ?? '') && `cache ${response.headers.get('cache-control')}`,
  ].filter(Boolean)
  if (problems.length) fail(`${address}: ${problems.join(', ')}`)
  else console.log(`ok    ${address}  (${type}, ${(await response.arrayBuffer()).byteLength} bytes)`)
}

for (const [address, status] of [['/api/photo/fixture-public-meal/480?v=2', 404], ['/api/photo/fixture-private-meal/480', 404], ['/api/photo/fixture-unknown-meal/480', 404], ['/api/photo/fixture-public-meal/960', 404],
  ['/api/photo/fixture-public-meal/original', 404], ['/api/thumb?w=480&u=https%3A%2F%2Ffirebasestorage.googleapis.com%2Fv0%2Fb%2Fmunchies-expo.firebasestorage.app%2Fo%2Fa.jpg', 410]]) {
  const response = await fetch(`${base}${address}`, { redirect: 'manual' })
  if (response.status !== status || response.headers.get('location')) fail(`${address}: status ${response.status}, location ${response.headers.get('location')}`)
  else console.log(`ok    ${address.slice(0, 60)}  refused (${status}), no redirect`)
}

{
  const robots = await (await fetch(`${base}/robots.txt`)).text()
  const groups = robots.split(/\n\s*\n/).map((group) => group.trim())
  const groupOf = (agent) => groups.find((group) => new RegExp(`^User-Agent: ${agent.replace('*', '\\*')}$`, 'im').test(group)) ?? ''
  for (const agent of ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot']) if (!/^Disallow: \/$/m.test(groupOf(agent))) fail(`robots.txt: ${agent} is not refused`)
  for (const agent of ['*', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'Bingbot', 'Googlebot']) {
    const group = groupOf(agent)
    const disallowed = [...group.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1])
    if (/^Allow:/m.test(group) || disallowed.join() !== '/api/photo/,/api/thumb') fail(`robots.txt: ${agent} group is wrong`)
  }
  if (!failures.some((f) => f.startsWith('robots.txt'))) console.log('ok    robots.txt: training crawlers refused; search and answer crawlers keep the pages, not the photo routes')
}

console.log(failures.length ? `\n${failures.length} failure(s).` : `\nNo Storage address or token in ${PAGES.length} pages (HTML and RSC); ${photoAddresses.size} photo addresses served by the photo route.`)
process.exit(failures.length ? 1 : 0)
