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
//
// 3 Dec 2026: it also covers a meal whose picture and link preview are a share card, a taste-match link and a table
// invite whose hosts have a photo (the invite preview's JSON included), and that no page's Content-Security-Policy
// still allows the Firebase Storage host.

const base = (process.argv[2] ?? '').replace(/\/$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(base)) {
  console.error('Usage: node scripts/check-photo-leaks.mjs http://localhost:<port>   (a local fixture server only)')
  process.exit(2)
}

const PLACE = '/places/kendal-street-kitchen-f10001'
const PAGES = ['/', '/id', PLACE, `/id${PLACE}`, '/places/fixture-cafe-f10002', '/meal/fixture-public-meal',
  '/places', '/standings', '/standings/london', '/partner', '/id/partner', '/p/fixture_kendal_0001', '/p/fixture_kendal_0001/d_00000000000000000001',
  `/taste/fixtureTaste/${'f'.repeat(43)}`,
  // a meal with a share card; a taste-match link and a table invite whose hosts have a photo
  '/meal/fixture-card-meal', `/taste/hostPhoto001/${'f'.repeat(43)}`, '/invite/hostPhoto001']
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
    if (/firebasestorage/i.test(response.headers.get('content-security-policy') ?? '')) fail(`${kind} ${page}: the Content-Security-Policy still allows Firebase Storage`)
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

// A meal with a share card: the picture on the page and both preview pictures are the card, by meal id.
{
  const html = await (await fetch(`${base}/meal/fixture-card-meal`)).text()
  const card = '/api/photo/card/meal/fixture-card-meal/story.jpg'
  const og = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
  const twitter = /<meta name="twitter:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
  if (!og.endsWith(card) || og !== twitter) fail(`card meal page: og:image "${og}", twitter:image "${twitter}"`)
  else console.log(`ok    card meal page og:image and twitter:image: ${og}`)
  if (!new RegExp(`<img[^>]+src="${card.replace(/[.]/g, '\\.')}"`).test(html)) fail('card meal page: the picture on the page is not the card address')
  else console.log(`ok    card meal page picture: ${card}`)
  photoAddresses.add(card)
}

// The hosts' photos: the taste page names its host by the link's public id; the table invite's preview (JSON, asked for
// by the page's script with the secret in the body) names its host by the invite's public id. Neither address carries
// the secret.
{
  const secret = 'f'.repeat(43)
  const taste = await (await fetch(`${base}/taste/hostPhoto001/${secret}`)).text()
  const tasteHost = '/api/photo/x/taste-host/hostPhoto001/192'
  if (!taste.includes(`src="${tasteHost}"`)) fail('taste page: the host photo is not named by public id')
  else console.log(`ok    taste page host photo: ${tasteHost}`)
  const response = await fetch(`${base}/api/table-invite/preview`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ publicId: 'hostPhoto001', secret }) })
  const text = await response.text()
  const tableHost = '/api/photo/x/table-host/hostPhoto001/240'
  let preview = null
  try { preview = JSON.parse(text) } catch { /* reported below */ }
  if (response.status !== 200 || preview?.state !== 'active') fail(`invite preview: status ${response.status}, body ${text.slice(0, 120)}`)
  else if (LEAK.test(text) || text.includes(secret)) fail('invite preview JSON: contains a Storage address, a token or the secret')
  else if (preview.hostAvatarUrl !== tableHost) fail(`invite preview JSON: hostAvatarUrl "${preview.hostAvatarUrl}"`)
  else console.log(`ok    invite preview JSON host photo: ${tableHost}  (no Storage address, token or secret)`)
  if (!/private, no-store/.test(response.headers.get('cache-control') ?? '')) fail('invite preview JSON: not private, no-store')
  photoAddresses.add(tasteHost); photoAddresses.add(tableHost)
  for (const address of photoAddresses) if (address.includes(secret)) fail(`${address}: a photo address carries the invite secret`)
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
  ['/api/photo/fixture-public-meal/original', 404],
  // cards: a meal with none, a stored card the lane does not have, a query, another format, a private meal
  ['/api/photo/card/meal/fixture-public-meal/story.jpg', 404], ['/api/photo/card/meal/fixture-card-meal/en.jpg', 404], ['/api/photo/card/meal/fixture-card-meal/story.jpg?v=2', 404],
  ['/api/photo/card/meal/fixture-card-meal/story.png', 404], ['/api/photo/card/meal/fixture-private-meal/story.jpg', 404], ['/api/photo/card/place/fixture_kendal_0001/story.jpg', 404],
  // hosts: a large size, a revoked invite, an unknown invite, an id with the secret attached
  ['/api/photo/x/table-host/hostPhoto001/720', 404], ['/api/photo/x/taste-host/hostPhoto001/480', 404], ['/api/photo/x/table-host/revokedTable/240', 404],
  ['/api/photo/x/taste-host/revokedTaste/192', 404], ['/api/photo/x/table-host/unknownTable/240', 404], [`/api/photo/x/table-host/hostPhoto001.${'f'.repeat(43)}/240`, 404],
  ['/api/thumb?w=480&u=https%3A%2F%2Ffirebasestorage.googleapis.com%2Fv0%2Fb%2Fmunchies-expo.firebasestorage.app%2Fo%2Fa.jpg', 410]]) {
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
