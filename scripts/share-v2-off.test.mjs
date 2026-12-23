import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { lane, KEY, MEAL_ROUTE, PLACE_ROUTE, PROFILE_ROUTE } from './share-v2-test-lane.mjs'

// RM20616 A12 U3 — the switch-off path. With SHARE_V2_PAGES absent the site must serve what makan-web
// main served at 365a96e. Three things hold that: the pages the Share v2 pages stand in for are not
// edited at all, the proxy sends every address where main's proxy sent it, and the new copy stays out of
// every page's client payload.
const BASE = '365a96e3e5dc1bbad080e04be04cdb49c8b2c42a'
const require = createRequire(import.meta.url)
const { NextRequest } = require('next/server')
const atBase = path => {
  try { return execFileSync('git', ['show', `${BASE}:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }) } catch { return null }
}
const baseAvailable = atBase('package.json') !== null
/** Fails unless every entry `base` has is in `now`, unchanged. `now` may add entries. */
function keepsEvery(now = {}, base = {}, label) {
  for (const [key, value] of Object.entries(base)) assert.deepEqual(now[key], value, `${label}: ${key} was changed or removed`)
}
const omit = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))

// Scope the major updates to these callers. Other tools still need minimatch 3.
const SECURITY_OVERRIDES = {
  '@typescript-eslint/typescript-estree@8.56.0': { minimatch: '11.0.19' },
  'gaxios@6.7.1': { uuid: '11.1.1' },
  'google-gax@4.6.1': { uuid: '11.1.1' },
  'teeny-request@9.0.0': { uuid: '11.1.1' },
}
// brace-expansion 5 needs its own balanced-match 4. Keep the root copy at 1 for older callers.
const NESTED_BALANCED_MATCH = 'node_modules/@typescript-eslint/typescript-estree/node_modules/balanced-match'

// Each digest covers JSON.stringify of the whole record, including the registry URL,
// tarball integrity, dependencies and install flags.
const SECURITY_LOCK_PINS = {
  'node_modules/@nodable/entities': ['3.1.0', 'f13ce3ee64aa41a96cd2091692ee0999a77d7a1db2a2ba2b30823c2f6e0f0d20'],
  'node_modules/anynum': ['1.0.1', 'efd2019075d070a37d7dddc2749c8259d23b45f553fcc86bce0bf782218c4cb7'],
  'node_modules/cross-spawn': ['7.1.2', 'b7e38fb41b9a5d50591df19963bdac517ea9d0be879c879297819ea735688272'],
  'node_modules/fast-xml-builder': ['1.3.2', '0c2366918733b8ae3ae96aed9521741ce691c9655b375440e7564659758306e7'],
  'node_modules/fast-xml-parser': ['5.12.1', '036f0ca379f0e684de765283de388bb8687d5f9d36e834e698616e5ea035b82d'],
  'node_modules/is-unsafe': ['2.0.3', 'c23b31fbce79a40e2e9d3f5c252316f7538f5b2313255bcbda2361465584040e'],
  'node_modules/path-expression-matcher': ['1.6.2', '974914d7f38bd403b78f9ee2a3afaeb61ada43fc03f0389dbf16ea5616abf56b'],
  'node_modules/protobufjs': ['7.6.6', 'bf81d327ff44bbdc9e61e32a75a334b2bbf381817a8362a2f190b06d7a0e74eb'],
  'node_modules/strnum': ['2.5.1', '68d70f2168a67025558da7c05e3f693fbae51a7cb39862a6200ed6a2cc5ba894'],
  'node_modules/websocket-driver': ['0.8.3', '3112ce2093e04a453a08b2ecb8388281f25975cc03e683acf41c8e2a0c1919d7'],
  'node_modules/websocket-extensions': ['0.3.0', 'e8e95fed1617828849611cc335e431baf74a24a4a3a09e7d136d8c2ad902f32a'],
  'node_modules/xml-naming': ['0.3.1', 'be75a30948ba4da06637ad1c5e00cec7319e8ea45efca94fb704e928cb5f0a90'],
  'node_modules/@isaacs/nonrecursive-glob-match': ['1.1.9', '7426a0c08e4fd664333ca0f78f8dc4f1a793360480be36a5eca9ec0a281bf3bc'],
  [NESTED_BALANCED_MATCH]: ['4.0.4', 'e2f7e48dce5b776c09f408b8277ef1846672fbb41ed543ad97c249ee432ec7c6'],
  'node_modules/@typescript-eslint/typescript-estree/node_modules/brace-expansion': ['5.1.6', 'c5cdeb3accfb83d582b95601e2712d3d341f9a0558633dc93dc12f5711781989'],
  'node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch': ['11.0.19', '0bc83f0efa60b43145fc1e06c9c10b9def480ba37fb59feb27f3a643cad61f47'],
  'node_modules/@typescript-eslint/typescript-estree/node_modules/semver': ['7.8.6', '2c3c07b9b0e8690b62aa1833d9ac2e4332b70c461903ec2d3ad9ea33e62d8874'],
  'node_modules/is-bun-module/node_modules/semver': ['7.8.6', '2c3c07b9b0e8690b62aa1833d9ac2e4332b70c461903ec2d3ad9ea33e62d8874'],
  'node_modules/jsonwebtoken/node_modules/semver': ['7.8.6', 'a0e4401d0f9c215f32370eaf9b1511e8270b027d52fdc5f0322009cdc5996762'],
  'node_modules/semver': ['6.3.2', '7eb23bc160b11cb2426a9fb90a72bfdd216fd6470ca7ae93d2bff72b5f59ed28'],
  'node_modules/uuid': ['11.1.1', 'ac828c4aae6b0e2b9e3f81daf854709bab8a97fc8348fb88a8221521272a7503'],
}

// RM20934 (23 Dec 2026): the site left Vercel, so its sign-in package and the packages only it used are gone.
// The packages below stay at the same version; npm now marks them as used only by dev or optional packages
// (cross-spawn's pin above is re-taken for the same flag). Nothing else may be removed or changed.
const RETIRED_DEPENDENCY = '@vercel/oidc'
const RETIRED_LOCK_RECORDS = [
  '@vercel/cli-config', '@vercel/cli-exec', '@vercel/oidc', '@vercel/oidc/node_modules/jose', 'execa', 'get-stream',
  'human-signals', 'merge-stream', 'mimic-fn', 'npm-run-path', 'onetime', 'os-paths', 'signal-exit',
  'strip-final-newline', 'xdg-app-paths', 'xdg-portable',
].map(name => `node_modules/${name}`)
const REFLAGGED_LOCK_RECORDS = {
  'node_modules/is-stream': { optional: true },
  ...Object.fromEntries(['isexe', 'path-key', 'shebang-command', 'shebang-regex', 'which', 'zod'].map(name => [`node_modules/${name}`, { dev: true }])),
}

function assertSecurityLockPins(installed) {
  for (const [path, [version, digest]] of Object.entries(SECURITY_LOCK_PINS)) {
    const record = installed[path]
    assert.equal(record?.version, version, `${path} must resolve to the reviewed version ${version}`)
    assert.equal(createHash('sha256').update(JSON.stringify(record)).digest('hex'), digest,
      `${path} differs from the reviewed lockfile record`)
  }
}

// Check the security pins even in a shallow clone without the historical share baseline.
test('the security updates retain their exact reviewed npm records', () => {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  assert.deepEqual(JSON.parse(readFileSync('package.json', 'utf8')).overrides, SECURITY_OVERRIDES)
  assertSecurityLockPins(packages)
})

/** The lines `now` adds to `base`, or null when `now` also changes or removes one of `base`'s lines. */
function addedLines(base, now) {
  const added = []
  const want = base.split('\n')
  let next = 0
  for (const line of now.split('\n')) {
    if (next < want.length && line === want[next]) next++
    else added.push(line)
  }
  return next === want.length ? added : null
}

// Every page, card and setting a share link can reach today, and the config this unit must not touch.
// RM20773 (26 Nov 2026) rebuilds these on purpose; the site checks and page tests for RM20773 cover them.
const UNTOUCHED = [
  'app/[locale]/places/[slug]/opengraph-image.tsx',
  'app/[locale]/meal/[id]/page.tsx', 'app/[locale]/_social-image.tsx', 'app/[locale]/opengraph-image.tsx', 'app/[locale]/twitter-image.tsx',
  'app/[locale]/p/[placeId]/page.tsx', 'app/[locale]/p/[placeId]/[dishId]/page.tsx', 'app/[locale]/p/[placeId]/PlaceLinkPage.tsx', 'app/[locale]/p/[placeId]/PlaceLinkActions.tsx',
  'app/[locale]/taste/[publicId]/[secret]/page.tsx', 'app/[locale]/invite/[publicId]/page.tsx', 'app/[locale]/invite/[publicId]/InviteLanding.tsx',
  'app/api/table-invite/preview/route.ts', 'app/api/thumb/route.ts', 'app/.well-known/assetlinks.json/route.ts',
  'app/not-found.tsx', 'app/global-not-found.tsx', 'app/robots.ts', 'app/globals.css', 'app/redesign.css',
  'components/PlaceMaitred.tsx', 'components/home/StoreLink.tsx', 'components/standings/public-pages.module.css',
  'lib/public-meal.ts', 'lib/taste-invite.ts', 'lib/place-link.ts', 'lib/place-directory.ts', 'lib/place-photo.ts', 'lib/maitred.ts', 'lib/eat-standings.ts', 'lib/firebase-admin.ts', 'lib/site-metadata.ts', 'lib/carry-link.ts', 'lib/links.ts', 'lib/rate-limit.ts',
  'i18n/availability.ts', 'i18n/paths.ts', 'i18n/request.ts', 'i18n/routing.ts',
  'apphosting.yaml', 'firebase.json', '.firebaserc',
]

// Devon, 24 Nov 2026: image work runs in a few slots per instance (lib/image-slots.ts) so bursts no
// longer exhaust memory. These pinned files may differ from 365a96e by exactly these edits, nothing else.
const SLOT_EDITS = {
  // Devon, 29 Nov 2026 ("pimp out the websites SEO, GEO and AI optimisation"; approved the invisible batch): robots.txt
  // also names the AI search and user-fetch crawlers. Every rule stays allow-all; nothing else in the file changes.
  'app/robots.ts': [
    ["// citation in an AI answer needs the bot to have read the page.\nconst AI_CRAWLERS = [\"GPTBot\", \"ChatGPT-User\", \"PerplexityBot\", \"ClaudeBot\", \"anthropic-ai\", \"Google-Extended\", \"Bingbot\"]\n", "// citation in an AI answer needs the bot to have read the page. The search and\n// user-fetch agents (OAI-SearchBot, Claude-SearchBot, Claude-User,\n// Perplexity-User, Applebot) are the ones that fetch pages for answers.\nexport const AI_CRAWLERS = [\n  \"GPTBot\",\n  \"OAI-SearchBot\",\n  \"ChatGPT-User\",\n  \"PerplexityBot\",\n  \"Perplexity-User\",\n  \"ClaudeBot\",\n  \"Claude-SearchBot\",\n  \"Claude-User\",\n  \"anthropic-ai\",\n  \"Google-Extended\",\n  \"Applebot\",\n  \"Applebot-Extended\",\n  \"Bingbot\",\n]\n"],
  ],
  'app/api/thumb/route.ts': [
    ["import { THUMB_WIDTHS, thumbSource } from '@/lib/thumb'\n", "import { THUMB_WIDTHS, thumbSource } from '@/lib/thumb'\nimport { withImageSlot } from '@/lib/image-slots'\n"],
    ["    const upstream = await fetch(u, { cache: 'force-cache' })\n    if (!upstream.ok) return NextResponse.redirect(u, 302)\n    const input = Buffer.from(await upstream.arrayBuffer())\n    const sharp = (await import('sharp')).default\n    const out = await sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()\n", "    const out = await withImageSlot(async () => {\n      const upstream = await fetch(u, { cache: 'force-cache' })\n      if (!upstream.ok) return null\n      const input = Buffer.from(await upstream.arrayBuffer())\n      const sharp = (await import('sharp')).default\n      return sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()\n    }, { maxWaitMs: 10_000 })\n    if (!out) return NextResponse.redirect(u, 302)\n"],
    // RM20773, 27 Nov 2026: the original photo is no longer kept in Next's fetch cache, and libvips' cache
    // is off, so resizes stop filling the instance's memory (measured: flat 130-150 MB over 120 resizes).
    ["      const upstream = await fetch(u, { cache: 'force-cache' })\n", "      // no-store: the resized result is CDN-cached for a year; keeping each 1-3 MB original in Next's\n      // fetch cache filled Cloud Run's in-memory disk and drove the instances out of memory (RM20773).\n      const upstream = await fetch(u, { cache: 'no-store' })\n"],
    ["      const sharp = (await import('sharp')).default\n", "      const sharp = (await import('sharp')).default\n      sharp.cache(false)   // libvips' operation cache only holds memory between one-off resizes\n"],
  ],
  'app/[locale]/_social-image.tsx': [
    ["import { join } from \"node:path\"\n", "import { join } from \"node:path\"\nimport { renderImage } from \"@/lib/image-slots\"\n"],
    ["  return new ImageResponse(\n", "  return renderImage(() => new ImageResponse(\n", 2],
    ["  )\n", "  ))\n", 2],
  ],
  'app/[locale]/places/[slug]/opengraph-image.tsx': [
    ["import { getPlacePhoto } from \"@/lib/place-photo\"\n", "import { getPlacePhoto } from \"@/lib/place-photo\"\nimport { renderImage, withImageSlot } from \"@/lib/image-slots\"\n"],
    ["    let input: Buffer\n    if (WEBSITE_FIXTURES) {\n      if (!/^\\/redesign\\/[a-z0-9-]+\\.(jpg|png|webp)$/.test(src)) return null\n      input = await readFile(join(process.cwd(), \"public\", src.slice(1)))\n    } else {\n      const res = await fetch(src, { next: { revalidate: 86400 } })\n      if (!res.ok) return null\n      input = Buffer.from(await res.arrayBuffer())\n    }\n    const sharp = (await import(\"sharp\")).default\n    const jpeg = await sharp(input).rotate().resize(560, 630, { fit: \"cover\" }).jpeg({ quality: 82 }).toBuffer()\n", "    const jpeg = await withImageSlot(async () => {\n      let input: Buffer\n      if (WEBSITE_FIXTURES) {\n        if (!/^\\/redesign\\/[a-z0-9-]+\\.(jpg|png|webp)$/.test(src)) return null\n        input = await readFile(join(process.cwd(), \"public\", src.slice(1)))\n      } else {\n        const res = await fetch(src, { next: { revalidate: 86400 } })\n        if (!res.ok) return null\n        input = Buffer.from(await res.arrayBuffer())\n      }\n      const sharp = (await import(\"sharp\")).default\n      return sharp(input).rotate().resize(560, 630, { fit: \"cover\" }).jpeg({ quality: 82 }).toBuffer()\n    })\n    if (!jpeg) return null\n"],
    ["  return new ImageResponse(\n", "  return renderImage(() => new ImageResponse(\n"],
    ["  )\n", "  ))\n"],
  ],
  // RM20773, 27 Nov 2026 (Devon: "Raise it to 1 GiB, merge and deploy"): the server's memory only, after one
  // out-of-memory restart during a photo-resize burst. Every other line of the hosting config stays as it was.
  'apphosting.yaml': [
    ["  memoryMiB: 512\n", "  memoryMiB: 1024\n"],
    // Devon, 2 Dec 2026 ("Every click, no cookies"; "Merge and deploy"): website measurement on, build time only.
    ["  # Website measurement stays off until Google automatic/enhanced collection and\n  # automatic user-provided data are disabled, and the revised disclosure is cleared.\n  # Then set NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=G-QM0LZQW7SZ at BUILD time.\n", "  # Website measurement (Devon, 2 Dec 2026: record every button and link pressed, cookieless).\n  # Deploy only while the G-QM0LZQW7SZ stream keeps enhanced measurement, automatic\n  # user-provided data and Google signals off (README \"Website measurement\").\n  - variable: NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID\n    value: G-QM0LZQW7SZ\n    availability:\n      - BUILD\n"],
  ],
  // RM20773, 28 Nov 2026 (Devon: "the website should be in whatever language the persons system is on, british people
  // in indonesia should be shown english not indonesian"): next-intl's locale cookie is off and only a language
  // switcher pick (MAKAN_LANG) is remembered. Every other line of the routing stays as it was.
  'i18n/routing.ts': [
    ["  localeDetection: true,\n  localeCookie: {\n    name: \"NEXT_LOCALE\",\n    maxAge: 60 * 60 * 24 * 365,\n    sameSite: \"lax\",\n  },\n})\n", "  localeDetection: true,\n  // Devon, 28 Nov 2026: \"the website should be in whatever language the persons system is on, british people in\n  // indonesia should be shown english not indonesian\". next-intl's own cookie remembered whichever language a visit\n  // last landed on (an /id link was enough) and then outranked the system language for a year. It no longer reads or\n  // writes one: a visit follows Accept-Language, a prefixed address shows its own language, and only an explicit pick\n  // in a language switcher is remembered (LANG_COOKIE, applied in proxy.ts). Never a geo or IP choice.\n  localeCookie: false,\n})\n\n/** Set only by the language switchers (an explicit pick); read by proxy.ts. The old NEXT_LOCALE cookie is ignored. */\nexport const LANG_COOKIE = \"MAKAN_LANG\"\nexport const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365\n"],
  ],
}
// Devon, 25 Nov 2026 ("always use our logo instead of the text makan if its an asset"; "Yes, on a website branch"):
// the preview picture for an unknown place shows the logo file instead of the typed word. These two pinned files may
// also differ by exactly these edits, applied after the image-slot edits; a place that exists draws what it drew.
const LOGO_EDITS = {
  "app/[locale]/_social-image.tsx": [
    ["\n/** Two words and the promise, in the brand face, for the decision home. */\nexport async function createDecisionSocialImage(title: string, sub: string, titleSize = 108) {\n", "\n// The site's wordmark file, public/redesign/logo-orange.svg (viewBox 902 x 209): its ink box in viewBox units.\nconst LOGO_INK = { left: 5.25, top: 5, height: 198.75, viewWidth: 902, viewHeight: 209 }\n\n/**\n * Two words and the promise, in the brand face, for the decision home. With `logo`, the title is the Makan logo file\n * instead of words typed in a font (Devon, 25 Nov 2026: \"always use our logo instead of the text makan if its an\n * asset\"): its ink as tall as the typed word's (76 % of the title size: 82 px at 108), in the same place, with the\n * title as its alt text.\n */\nexport async function createDecisionSocialImage(title: string, sub: string, titleSize = 108, { logo = false }: { logo?: boolean } = {}) {\n"],
    ["  ])\n", "  ])\n  const logoUri = logo ? `data:image/svg+xml;base64,${(await readFile(join(process.cwd(), \"public\", \"redesign\", \"logo-orange.svg\"))).toString(\"base64\")}` : null\n  const logoScale = Math.round(titleSize * 0.76) / LOGO_INK.height\n"],
    ["          <div style={{ display: \"flex\", flexDirection: \"column\" }}>\n            <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1, letterSpacing: \"-3px\", color: \"#2B1503\" }}>{title}</div>\n", "          <div style={{ display: \"flex\", flexDirection: \"column\" }}>\n            {logoUri ? (\n              <div style={{ display: \"flex\", height: titleSize }}>\n                {/* eslint-disable-next-line @next/next/no-img-element */}\n                <img src={logoUri} alt={title} width={Math.round(LOGO_INK.viewWidth * logoScale)} height={Math.round(LOGO_INK.viewHeight * logoScale)}\n                  style={{ marginTop: Math.round(titleSize * 0.157 - LOGO_INK.top * logoScale), marginLeft: Math.round(8 - LOGO_INK.left * logoScale) }} />\n              </div>\n            ) : (\n              <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1, letterSpacing: \"-3px\", color: \"#2B1503\" }}>{title}</div>\n            )}\n"],
  ],
  "app/[locale]/places/[slug]/opengraph-image.tsx": [
    ["  const place = await getDirectoryPlace(slug)\n  if (!place) return createDecisionSocialImage(\"Makan\", t.somewhere, 108)\n", "  const place = await getDirectoryPlace(slug)\n  if (!place) return createDecisionSocialImage(\"Makan\", t.somewhere, 108, { logo: true })\n"],
  ],
}
// Devon, 19 Dec 2026 ("use our orange makan M logo not this one"): the decision card's traced M is the App Store icon
// file instead (lib/og-app-icon.ts). Applied after the logo edits; nothing else on the card changes.
const APP_ICON_EDITS = {
  "app/[locale]/_social-image.tsx": [
    ["import { renderImage } from \"@/lib/image-slots\"\n", "import { renderImage } from \"@/lib/image-slots\"\nimport { appIconRadius, appIconUri } from \"@/lib/og-app-icon\"\n"],
    ["  const [bold, regular] = await Promise.all([\n    readFile(join(fontsDir, \"PlusJakartaSans-Bold.ttf\")),\n    readFile(join(fontsDir, \"PlusJakartaSans-Regular.ttf\")),\n  ])\n", "  const [bold, regular, appIcon] = await Promise.all([\n    readFile(join(fontsDir, \"PlusJakartaSans-Bold.ttf\")),\n    readFile(join(fontsDir, \"PlusJakartaSans-Regular.ttf\")),\n    appIconUri(),\n  ])\n"],
    ["        <svg viewBox=\"0 0 512 512\" width=\"96\" height=\"96\" xmlns=\"http://www.w3.org/2000/svg\">\n          <path fill=\"#FF9932\" d={M_MARK_PATH} />\n        </svg>\n", "        {/* The Makan app icon (lib/og-app-icon.ts; Devon, 19 Dec 2026: \"use our orange makan M logo not this one\"). */}\n        {/* eslint-disable-next-line @next/next/no-img-element */}\n        <img src={appIcon} alt=\"\" width={96} height={96} style={{ width: 96, height: 96, borderRadius: appIconRadius(96) }} />\n"],
  ],
}
// Devon, 1 Dec 2026 ("remove the | line anywhere, it breaks our website"): a venue name read straight from Firestore
// shows its "|" as a comma (lib/venue-name.ts). These pinned readers may also differ by exactly these edits; every
// other line, gate and field stays as it was. taste-invite.ts inlines the rule because its node test imports it bare.
const NAME_EDITS = {
  'lib/place-link.ts': [
    ["import { getDb } from '@/lib/firebase-admin'\n", "import { getDb } from '@/lib/firebase-admin'\nimport { venueName } from '@/lib/venue-name'\n"],
    ["  const name = text(venue.displayName)\n", "  const name = venueName(text(venue.displayName))\n"],
  ],
  'lib/taste-invite.ts': [
    ["locationName: clip(meal.locationName, 60), imageURL }]", "locationName: clip(typeof meal.locationName === \"string\" ? meal.locationName.replace(/\\s*[|｜¦]+\\s*/g, \", \").replace(/^[\\s,]+|[\\s,]+$/g, \"\") : meal.locationName, 60), imageURL }]"],
  ],
}
// Devon, 10 Dec 2026 ("i want all analytics measured over all makan assets"): our own count now runs on the share and
// handoff pages (Google still never does), so their named events use the app's snake_case names, a press that sends its
// own named event carries data-analytics-named (counted once), a store button carries its data-surface (counted once as
// store_cta_clicked by the site's click listener) and a Google Play link names its surface in Play's campaign referrer
// (lib/store-campaign.ts). These pinned files may also differ by exactly these edits; every other line stays as it was.
const ANALYTICS_EDITS = {
  "app/[locale]/p/[placeId]/PlaceLinkActions.tsx": [
    ["import { GOOGLE_PLAY_URL } from \"@/lib/links\"\n", "import { playStoreUrl } from \"@/lib/store-campaign\"\n"],
    ["track(\"Place Link Open Clicked\")", "track(\"place_link_open_clicked\")"],
    ["encodeURIComponent(GOOGLE_PLAY_URL)", "encodeURIComponent(playStoreUrl(\"place-link\"))"],
    ["track(\"Place Link Get App Clicked\")", "track(\"place_link_get_app_clicked\")"],
    ["      <a href={`makanapp://${appPath}`} onClick={open} className={className.primary}>{openLabel}</a>\n      <Link href=\"/app\" onClick={get} className={className.secondary}>{getLabel}</Link>\n", "      {/* data-analytics-named: each press is counted once, by its own named event. */}\n      <a href={`makanapp://${appPath}`} onClick={open} className={className.primary} data-analytics-named=\"\">{openLabel}</a>\n      <Link href=\"/app\" onClick={get} className={className.secondary} data-analytics-named=\"\">{getLabel}</Link>\n"],
  ],
  "components/home/StoreLink.tsx": [
    ["import { useLocale, useTranslations } from \"next-intl\"\n", "import { useTranslations } from \"next-intl\"\n"],
    ["import { track } from \"@/lib/website-analytics\"\nimport { APP_STORE_URL, GOOGLE_PLAY_URL } from \"@/lib/links\"\n", "import { APP_STORE_URL } from \"@/lib/links\"\nimport { playStoreUrl, type StoreSurface } from \"@/lib/store-campaign\"\n"],
    ["/** Every App Store CTA includes its Google Play counterpart. */\n", "/**\n * Every App Store CTA includes its Google Play counterpart. A press on either is counted once, as\n * store_cta_clicked, by the site's one click listener (lib/website-analytics.ts) from data-surface.\n */\n"],
    ["{ location: string; className?: string;", "{ location: StoreSurface; className?: string;"],
    ["  const locale = useLocale()\n", ""],
    ["<a href={APP_STORE_URL} className={`min-h-11 ${className ?? \"\"}`} onClick={(event) => { track(\"App Store CTA Clicked\", { location, locale }); onStoreClick?.(event) }}>", "<a href={APP_STORE_URL} data-surface={location} className={`min-h-11 ${className ?? \"\"}`} onClick={(event) => onStoreClick?.(event)}>"],
    ["<a href={GOOGLE_PLAY_URL} onClick={(event) => { track(\"Google Play CTA Clicked\", { location, locale }); onStoreClick?.(event) }} className=", "<a href={playStoreUrl(location)} data-surface={location} onClick={(event) => onStoreClick?.(event)} className="],
  ],
  // RM20616 venue onboarding D, website part W (Devon approved direction D, 17 Dec 2026): the claim page's store button
  // carries the claim link and keeps its Play campaign in the same referrer. An optional `surface` only; without it the
  // Play link and the iPhone copy are as before (scripts/claim-join.test.mjs).
  'lib/carry-link.ts': [
    ["import { APP_STORE_URL, GOOGLE_PLAY_URL } from \"@/lib/links\"\n", "import { APP_STORE_URL, GOOGLE_PLAY_URL } from \"@/lib/links\"\nimport { storeCampaign, type StoreSurface } from \"@/lib/store-campaign\"\n"],
    ["/** The Play Store listing that hands `link` to the installed app as its install referrer. */\nexport function playUrlWithLink(link: string): string {\n  return `${GOOGLE_PLAY_URL}&referrer=${encodeURIComponent(`l=${encodeURIComponent(link)}`)}`\n", "/**\n * The Play Store listing that hands `link` to the installed app as its install referrer. With a `surface`, the\n * referrer also carries that button's campaign pairs (lib/store-campaign.ts), so Play Console still counts the install\n * by campaign; the app reads only the `l=` pair (munchies-rn utils/firstOpenLink.ts targetFromPlayReferrer).\n */\nexport function playUrlWithLink(link: string, surface?: StoreSurface): string {\n  const pairs = [...(surface ? [storeCampaign(surface)] : []), `l=${encodeURIComponent(link)}`]\n  return `${GOOGLE_PLAY_URL}&referrer=${encodeURIComponent(pairs.join(\"&\"))}`\n"],
    ["export async function goToStoreWithLink(link: string): Promise<boolean> {", "export async function goToStoreWithLink(link: string, surface?: StoreSurface): Promise<boolean> {"],
    ["window.location.href = playUrlWithLink(link)\n", "window.location.href = playUrlWithLink(link, surface)\n"],
    // Devon, 19 Dec 2026, "Yes, all three (Rec.)" (part 3, C1): with a `surface`, the iPhone App Store link carries Apple's
    // campaign token for it (lib/store-campaign.ts appStoreUrl, plain until the provider token is set). Without one, as before.
    ["import { storeCampaign, type StoreSurface } from \"@/lib/store-campaign\"\n", "import { appStoreUrl, storeCampaign, type StoreSurface } from \"@/lib/store-campaign\"\n"],
    ["  window.location.href = APP_STORE_URL\n", "  window.location.href = surface ? appStoreUrl(surface) : APP_STORE_URL\n"],
  ],
}
// The pinned routes now return what lib/image-slots.ts returns, so it is pinned too: any edit to it,
// renderImage's status or headers included, must come back through this guard with a new hash.
const IMAGE_SLOTS_SHA256 = '0e14ad3eeb2fbaa622fd4a57572b815a278cc88b8c1321acc46c69c17e8339ee'
// Security audit, 30 Nov 2026: these files are pinned to their reviewed text instead of 365a96e. The live meal page checks
// its author's account as the v2 page does and drops the saved-handle fallback (scripts/leaf-data.test.mjs); the
// thumbnail route capped type, bytes and pixels (those caps now live in the photo route, lib/photo.test.mjs); the
// rate limiter reads App Hosting's client address (lib/client-address.test.mjs). Any further edit comes back here.
// 1 Dec 2026: the meal page also shows a venue name's "|" as a comma (lib/venue-name.ts, NAME_EDITS above); two added
// lines after the meal read, no gate or field changed. Re-pinned from a14cabdb… to this text.
// Website photo protection (Devon, 2 Dec 2026, "Build as proposed"; tasks/web-photo-protection-build-prompt-2026-12-02.md): a
// diner's photo is served by meal id through /api/photo and no page carries a Storage address or its token. These pinned
// files change for that and are re-pinned to their reviewed text; any further edit comes back here.
//   meal page            the photo by meal id (the share card when the meal has one), and `robots: index false`
//   /api/thumb           retired: it answers 410 and fetches, resizes and redirects nothing
//   robots.ts            AI training crawlers refused; search, answer and link-preview crawlers named; photo routes disallowed
//   place card, /p/, taste   the place's meal count is its public count; photos by id through /api/photo
//   place-directory, maitred a page is handed six meals per place and no file address (scripts/photo-route.test.mjs,
//                            lib/aggregates/page-cap.test.mjs)
// Devon, 3 Dec 2026 ("remove horizontal lines everywhere on the website"): the horizontal divider lines go from every
// page, these pinned ones included. These files may also differ by exactly these edits, each removing one line's
// border declaration or Tailwind class; spacing, colour, copy and every other rule stay as they were.
const LINE_EDITS = {
  'app/redesign.css': [
    ['padding-top:22px;border-top:1px solid #fff7ee33;', 'padding-top:22px;'],
    ['.home-faq details{border-bottom:1px solid var(--line)}', ''],
  ],
  'components/PlaceMaitred.tsx': [
    ['<div className="mt-5 border-t border-white/10 pt-4">', '<div className="mt-5 border-white/10 pt-4">'],
    ['<dl className="mt-5 space-y-3 border-t border-white/10 pt-4">', '<dl className="mt-5 space-y-3 border-white/10 pt-4">'],
  ],
  'components/standings/public-pages.module.css': [
    ['.table th, .table td { padding: 22px 16px; border-bottom: 1px solid var(--color-brand-line); vertical-align: middle; }', '.table th, .table td { padding: 22px 16px; vertical-align: middle; }'],
    ['.directoryList li { min-width: 0; border-bottom: 1px solid var(--color-brand-line); }', '.directoryList li { min-width: 0; }'],
  ],
}
// Shared meal page (Devon, 18 Dec 2026, funnel dissection: "Lift the pin and build those three"): the pin moves from the
// whole file to the part that reads and gates the meal. getMeal (the public-meal gate, the author's account and age
// checks, the venue-visibility rule for naming them), storyCard and generateMetadata stay byte-for-byte as audited
// (previous whole-file pin 55d8d9a7…). The page body below may change, but must keep its two redirects for a missing
// meal or photo and must read nothing itself: every value it shows comes from getMeal or the public place directory.
const MEAL_PAGE = 'app/[locale]/meal/[id]/page.tsx'
const MEAL_GATE_SHA256 = '1bd704f1f4c256b193a271ccd97ee2edcdf1ac6fd375cb640063993b8fda02e9'
function assertMealGate(path) {
  const text = readFileSync(path, 'utf8')
  const from = text.indexOf('const getMeal = cache('), to = text.indexOf('export default async function MealPage')
  assert.ok(from > 0 && to > from, `${path}: getMeal and MealPage are where the guard expects them`)
  assert.equal(createHash('sha256').update(text.slice(from, to)).digest('hex'), MEAL_GATE_SHA256, `${path}: the meal read, its gate or its metadata changed since the security audit`)
  const body = text.slice(to)
  assert.match(body, /const meal = await getMeal\(id\)\n/, `${path}: the page reads the meal only through getMeal`)
  assert.match(body, /if \(!meal\) \{\n\s+redirect\("\/"\)\n\s+\}/, `${path}: a meal getMeal refuses still redirects home`)
  assert.match(body, /if \(!imageUrl\) redirect\("\/"\)/, `${path}: a meal without a photo still redirects home`)
  for (const read of ['getDb(', '.collection(', '.doc(', 'getAll(', 'fixtureMeal(']) assert.ok(!body.includes(read), `${path}: the page body reads ${read} itself`)
}
const SECURITY_PINNED = {
  'app/api/thumb/route.ts': 'e106647f99fd4cf07d3c9c0766f0303494332d533bfb54f6bc19874ef5441ec1',
  // RM20934 (23 Dec 2026): Firestore signs in with ADC only; the stored-key and Vercel paths are gone.
  'lib/firebase-admin.ts': '5e17c845d5387f63dfc4824a52b4fc9b7a8dff9518dc6820248e09017805fdec',
  'lib/rate-limit.ts': '281ca8620d7252b9c16c2e9b20fb4a42fc15a0f353ccd6389b9fddcb45eb6bb2',
  // 3 Dec 2026 (Devon, "Yes, fix it"): the card is sent as a JPEG so WhatsApp, which ignores large pictures, draws it.
  // also 3 Dec 2026: the card fills a plural message itself, so an English card no longer prints the plural rule.
  // RM20616 (Devon, 19 Dec 2026, Q2 "Every venue link"): a held seat with a published usual draws the Maitre d' pick
  // (crown, "What to order here", the dish, the venue) from the same public snapshot the page reads (lib/maitred.ts,
  // unchanged); no person is named and nothing new is read. The pick card lives 5 minutes (the snapshot's age), not the
  // drawn card's immutable year, so an edited or withdrawn pick does not linger.
  // RM20616 D2 (Devon, 19 Dec 2026, "Build D2 + L3 (Rec.)"): the pick card shows a public meal photo of the pick itself,
  // full bleed, found by lib/pick-photo.ts from the page's own public meals and their server dish links (the binding
  // lib/dish-wall-data.ts uses); with none, the crown side. A venue with a pick no longer fetches Google's photo for its
  // card. No person is named. Re-pinned from 67634252… to this text.
  // 19 Dec 2026 (Devon, "use our orange makan M logo not this one"): the cards' traced M is replaced by the App Store icon
  // file (lib/og-app-icon.ts, public/press/makan-app-icon-256.png); nothing new is read from the database or the network.
  // Re-pinned from c68739a3… to this text.
  'app/[locale]/places/[slug]/opengraph-image.tsx': '5b63f4702459535a362815d616516421fc572a19266915be19319f205df4f11e',
  'app/[locale]/p/[placeId]/PlaceLinkPage.tsx': 'dabc06b5de80168e54c0aa81ed1a2df69c2fb20cc13cbcedecca08094df1e65a',
  'app/[locale]/taste/[publicId]/[secret]/page.tsx': '939a37bfcb2a9cf75faef7191a57d6bf18c1e0234e1836aa03f1844426a1cf0e',
  'app/robots.ts': '613ffe652ae0954c0ea0a8a73c6278c9d083a10e7bea0b0ff0483605cd632d39',
  'lib/place-directory.ts': '8bc7df3ead28a4726cae0b84eec83138dc6eb9b4d0ae039284c84fdb19f568c8',
  'lib/maitred.ts': 'cd6332de8b4f4c46b70d6f80a25bbf6b9a3254a3b9c0939e763141bbe6dee25c',
  // Website photo protection, follow-up (Devon, 3 Dec 2026, "Approve plan"): the last Storage addresses leave the pages.
  // A share card is served by its subject through /api/photo/card at its own size (1200 px wide at most), and an invite
  // host's photo by the invite's public id through /api/photo/x (240 px at most, never the invite's secret). These pinned
  // files change for that and are (re-)pinned to their reviewed text; any further edit comes back here.
  //   meal page (re-pinned above, was 61a12a86…)   the story card by meal id; a stored card that is not Makan's own file is not a card
  //                                                (review fix, same day, was a76256fa…: nor is the meal's own photo named as its card)
  //   taste page (re-pinned above, was 2b781f9a…)  the host's photo by the link's public id
  //   InviteLanding, table-invite preview          the preview names the host's photo by this site's own address, or none
  //   lib/taste-invite.ts                          the host's photo address by public id (loadTasteInviteHostAvatar); the landing
  //                                                page's own checks and answers are unchanged (lib/taste-invite.test.mjs). Pinned by
  //                                                hash from here on, so its NAME_EDITS entry above is no longer consulted.
  // Devon, 10 Dec 2026 ("i want all analytics measured over all makan assets"): the invite's "Open in Makan" press is
  // sent as table_invite_open_app_clicked (was "Table Invite Open App Clicked") and carries data-analytics-named so the
  // site's click listener does not count it twice. Two changed lines, nothing else. Re-pinned from 59ff3067… to this text.
  'app/[locale]/invite/[publicId]/InviteLanding.tsx': 'd6224991195ac3c361245bd2e9f494d4491fbe357ac7ccc68c5e368274b829fa',
  'app/api/table-invite/preview/route.ts': 'd64bf039d46eccf9e06714e8846cf9632af52b475f375b1e69a148aba9fa9033',
  'lib/taste-invite.ts': '086ad40e2a8a668da19e8aade0e6f66d60b2d07621ac8cfdf5805486eb6d25af',
}

/** `base` with each edit applied exactly `times` times (default once); fails if an edit does not occur that often. */
function withEdits(path, base, edits) {
  let out = base
  for (const [before, after, times = 1] of edits) {
    assert.equal(out.split(before).length - 1, times, `${path}: expected ${times} of ${JSON.stringify(before.slice(0, 50))} at ${BASE.slice(0, 7)}`)
    out = out.split(before).join(after)
  }
  return out
}

test('switch off: every page, card and config a share link reaches today is byte-identical to main at 365a96e, or to its security-audit pin', { skip: !baseAvailable && 'commit 365a96e is not in this clone' }, () => {
  for (const path of UNTOUCHED) {
    if (path === MEAL_PAGE) { assertMealGate(path); continue }
    if (SECURITY_PINNED[path]) {
      assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), SECURITY_PINNED[path], `${path} changed since its security-audit pin`)
      continue
    }
    const base = atBase(path)
    const edits = [...(SLOT_EDITS[path] || []), ...(LOGO_EDITS[path] || []), ...(APP_ICON_EDITS[path] || []), ...(NAME_EDITS[path] || []), ...(LINE_EDITS[path] || []), ...(ANALYTICS_EDITS[path] || [])]
    const expected = edits.length ? withEdits(path, base, edits) : base
    assert.equal(readFileSync(path, 'utf8'), expected, `${path} differs from ${BASE.slice(0, 7)}${edits.length ? ' plus its image-slot, logo, name, line and analytics edits' : ''}`)
  }
  assert.equal(createHash('sha256').update(readFileSync('lib/image-slots.ts')).digest('hex'), IMAGE_SLOTS_SHA256, 'lib/image-slots.ts changed: the pinned share routes return what it returns')
})

test('switch off: the only edits to existing files are additive and inert', { skip: !baseAvailable && 'commit 365a96e is not in this clone' }, () => {
  // The 30 Nov partner page rewrite replaces these specific values. Pin the approved versions in
  // both languages, including the prior owner-access FAQ edit; the rest still compares to BASE.
  // Devon, 2 Dec 2026 ("Approve all", strategy/website-direction-2026-11-25/PARTNER-WORD-LEDGER-2026-12-02.md):
  // the partner pitch rewrite, which also changes heroRich and getting_started_titleRich.
  // Devon, 5 Dec 2026 ("Approve all", PARTNER-WORD-LEDGER-2026-12-05.md, claim-first plan): the
  // owner's-problem hero, the claim / menu / regulars steps, the Maître d' crown title and the 2.0.1 trial line.
  // Devon, 14 Dec 2026 ("edge cases dont have to be explicitly said how we handle it"): cut-only edits to the
  // claim step (no claim-check sentence) and two FAQ answers (no visibility-choices line, no "where the tool is
  // available", no reward rule). No words were added.
  // Devon, 16 Dec 2026 (copy from the Clive pitch): intro is "Makan shows a first-time guest what your top regular
  // orders. Claiming your restaurant is free." Bahasa signed off by Claude as Devon's Bahasa reader (20 Nov 2026).
  // Same day ("make them orange"): offer_titleRich's orange narrows to "your regulars" / "pelanggan tetapmu"; no words change.
  // 16 Dec 2026, B8: the Indonesian intro now uses “pelanggan tetap teratasmu”.
  const partnerCopyKeys = ['hero', 'heroRich', 'intro', 'offer', 'proof_title', 'proof_body', 'offer_title', 'offer_body',
    'faqs', 'tools', 'getting_started_title', 'getting_started_titleRich', 'getting_started',
    'hero_q', 'proof_titleRich', 'proof_intro', 'pro_trial']
  // Re-pinned with Devon's approval, 18 Dec 2026 ("approve the hash re-pin"): hero "Hospitality shouldn’t end at
  // your door." / "Keramahan seharusnya tidak berhenti di depan pintu.", and the humanizer pass on proof_intro and
  // FAQ 1 that he ran over the whole page.
  const partnerCopyHashes = {
    en: 'f2c5c48eb65c07c9f1625b779c1f745ac5129ae151ac93a8c0b9d7277da8231d',
    id: '180e3763bd3fa1455fb7a6d6631c10b88359ee80ec188199265395b2fb59d7b0',
  }
  // Same plan: the partner page's search title and description say "claim".
  const partnerMeta = {
    'Partner.metaTitle': { en: 'Claim your restaurant on Makan', id: 'Klaim restoranmu di Makan' },
    'Partner.metaDescription': {
      en: 'Claim your restaurant on Makan for free. Guests who keep coming back earn their place as your regulars. No commission.',
      id: 'Klaim restoranmu di Makan secara gratis. Tamu yang terus kembali mendapat tempat sebagai pelanggan tetapmu. Tanpa komisi.',
    },
  }
  const claimMeta = (path) => (now) => Object.values(partnerMeta[path]).includes(now)
  // Devon, 29 Nov 2026, approved the exact wording: restaurant page titles drop "meals & " / "makanan & " and " | Makan"
  // so they fit in search results. Only that cut is allowed: the rest of each title stays as it was.
  const shortenedTitle = (now, base) => typeof now === 'string' && now === base.replace(/(meals & |makanan & )/, '').replace(/ \| Makan$/, '') && now !== base
  // Devon, 2 Dec 2026 ("Approve and build"): the claim page's Bahasa meal count says "makanan", as Bahasa meal copy
  // has since 21 Nov; English is unchanged.
  const makanan = (now, base) => now === base || now === base.replace(/momen makan/g, 'makanan')
  // Devon, 9 Dec 2026 ("Approve, open PR"), after a site audit flagged search snippets over 160 characters and
  // a 61-character city title: these exact shorter standings titles and descriptions.
  const standingsMeta = {
    'Standings.cityMetaTitle': {
      en: '{city}: restaurants diners keep picking — Makan',
      id: '{city}: restoran yang terus dipilih tamu — Makan',
    },
    'Standings.cityMetaDescription': {
      en: "Restaurants in {city}, {country}, ranked by Eats: each time a diner picks one place's meal over another's in Eat or Yeet, the winner gets an Eat.",
      id: 'Peringkat restoran di {city}, {country}: tiap kali tamu memilih makanan satu tempat daripada tempat lain di Eat or Yeet, pemenangnya dapat Eat.',
    },
    'Standings.metaDescription': {
      en: 'Restaurants ranked by Eats: every time a diner picks a meal from one place over a meal from another in Eat or Yeet, the winner gets an Eat.',
      id: 'Restoran diurutkan berdasarkan Eat: tiap kali tamu memilih makanan satu tempat daripada tempat lain di Eat or Yeet, pemenangnya dapat satu Eat.',
    },
  }
  const shorterStandings = (path) => (now) => Object.values(standingsMeta[path]).includes(now)
  // Devon 10 Dec 2026, Bahasa marketing audit rows W10–W15 (PR #143): these exact Bahasa values, and the
  // home page description's English twin ("Free on iPhone and Android."). Other English values stay as they were.
  const auditCopy = {
    'Decision.Metadata.description': {
      en: 'Your regular spot. Your usual order. Save meals, earn its Maître d’ title and help the next diner choose what to order. Free on iPhone and Android.',
      id: 'Tempat langgananmu. Pesanan andalanmu. Simpan makanan, raih gelar Maître d’, dan bantu orang berikutnya milih pesanan. Gratis di iPhone dan Android.',
    },
    'Metadata.site.title': { id: 'Makan — Ingat setiap makanan' },
    'Metadata.site.description': { id: 'Diary makanan untuk menyimpan apa yang kamu makan, di mana, dan bareng siapa.' },
    'Partner.findTitle': { id: 'Temukan restoranmu' },
    'Partner.findBody': { id: 'Cari restoranmu untuk mengklaimnya di aplikasi Makan. Gratis.' },
    'Partner.findCantCta': { id: 'Ceritakan tentang tempatmu' },
    'Claim.metaTitleUnknown': { id: 'Klaim restoranmu di Makan' },
    'Claim.howItWorks': { id: 'Kamu akan mengklaimnya di aplikasi Makan. Kami memeriksa setiap klaim sebelum disetujui.' },
    'Claim.howItWorksFind': { id: 'Kamu mengklaimnya di aplikasi Makan: buka aplikasi, cari restoran ini lalu ketuk "Pemilik tempat ini? Klaim". Kami memeriksa setiap klaim sebelum disetujui.' },
    'Claim.tellUsAboutPlace': { id: 'Ceritakan tentang tempatmu' },
    // 16 Dec 2026, B8: use the app’s term for regular diners in Indonesian.
    'Decision.Landing.regularsLabel': { id: 'Pelanggan tetap' },
    'Decision.Maitred.title': { id: 'Pesanan andalan para pelanggan tetap.' },
    'Decision.Maitred.body': { id: 'Maître d’ adalah pelanggan tetap teratas sebuah restoran di Makan. Sebagian memberi tahu menu yang sebaiknya dipesan. Saat ini {count} restoran punya Maître d’.' },
    'Redesign.restaurantheadline': { id: 'Biar pelanggan tetapmu memandu tamu baru.' },
    'Redesign.restaurantbody': { id: 'Pelanggan tetapmu tahu menumu. Lewat Maître d’, pesanan andalan mereka bisa membantu tamu baru memilih hidangan.' },
    'Redesign.end': { id: 'Pesanan berikutnya, jangan asal.' },
    'Redesign.widget.regularsLabel': { id: 'Pelanggan tetap' },
    // Devon 13 Dec 2026, polish auditions (website fix 1, option B): shorter Bahasa deletion buttons that fit one line
    // at 375px. English is unchanged.
    'DataDeletion.cta': { id: 'Email kami untuk hapus data' },
    'AccountDeletion.cta': { id: 'Email kami untuk hapus akun' },
  }
  const approvedAuditCopy = (path) => (now, base) => now === base || Object.values(auditCopy[path]).includes(now)
  // Devon 11 Dec 2026 ("Approve as written"): the Maître d' FAQ "Who can see my profile and usual order?" says the
  // website shows a holder only as "A regular", without name or photo. Only that answer changes; every other FAQ stays.
  const maitredFaqAnswer = {
    en: 'People using the App can see your Makan name, photo and title. On our website, anyone can see your title and restaurant, but you are shown only as “A regular”, without your name or photo. Your usual order appears only when you publish it. Meal history and visit counts stay off the card. Turn participation off in Makan to withdraw your title and order; your diary stays.',
    id: 'Orang yang memakai Aplikasi dapat melihat nama Makan, foto, dan gelarmu. Di situs kami, siapa pun dapat melihat gelar dan restoranmu, tetapi kamu hanya ditampilkan sebagai “Pelanggan tetap”, tanpa nama atau foto. Pesanan andalan hanya muncul saat kamu menerbitkannya. Riwayat makanan dan jumlah kunjungan tidak tampil di kartu. Matikan keikutsertaan Maître d’ di Makan untuk menarik gelar dan pesanan; diarimu tetap ada.',
  }
  const maitredFaqs = (now, base) => Array.isArray(now) && now.length === base.length && now.every((faq, i) => i === 4
    ? faq.question === base[i].question && Object.values(maitredFaqAnswer).includes(faq.answer)
    : JSON.stringify(faq) === JSON.stringify(base[i]))
  const EDITED = { 'MaitredPage.faqs': maitredFaqs, 'Places.metaTitleFoodLocated': shortenedTitle, 'Places.metaTitleFood': shortenedTitle, 'Claim.meals': makanan,
    'Partner.metaTitle': claimMeta('Partner.metaTitle'), 'Partner.metaDescription': claimMeta('Partner.metaDescription'),
    ...Object.fromEntries(Object.keys(standingsMeta).map(path => [path, shorterStandings(path)])),
    ...Object.fromEntries(Object.keys(auditCopy).map(path => [path, approvedAuditCopy(path)])) }
  const pinnedPartnerPaths = new Set(partnerCopyKeys.map(key => `PartnerRedesign.${key}`))
  const keepsStrings = (now, base, label) => {
    for (const [key, value] of Object.entries(base)) {
      const path = `${label}.${key}`.split('.').slice(1).join('.'), edited = EDITED[path]
      if (pinnedPartnerPaths.has(path)) continue
      if (edited) assert.ok(edited(now?.[key], value), `${label}.${key} changed beyond its approved edit`)
      else if (value && typeof value === 'object' && !Array.isArray(value)) keepsStrings(now?.[key], value, `${label}.${key}`)
      else assert.deepEqual(now?.[key], value, `${label}.${key} was changed or removed`)
    }
  }
  for (const locale of ['en', 'id']) {
    const now = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
    const { SharePages, ...rest } = now
    assert.ok(SharePages && Object.keys(SharePages).length > 0)
    const partnerCopy = partnerCopyKeys.map(key => [key, rest.PartnerRedesign[key]])
    assert.equal(createHash('sha256').update(JSON.stringify(partnerCopy)).digest('hex'), partnerCopyHashes[locale],
      `${locale}: the approved partner copy changed`)
    keepsStrings(rest, JSON.parse(atBase(`messages/${locale}.json`)), locale)
  }
  // Layout: the one change keeps that namespace out of the client payload, so pages carry what they carried.
  const layout = readFileSync('app/[locale]/layout.tsx', 'utf8')
  const filter = layout.match(/const clientMessages = Object\.fromEntries\(\s*Object\.entries\(messages\)\.filter\((.*?)\),\s*\)/s)?.[1]
  assert.ok(filter, 'the layout filters the client messages')
  const keep = new Function(`return ${filter}`)()
  const messages = JSON.parse(readFileSync('messages/en.json', 'utf8'))
  const client = Object.fromEntries(Object.entries(messages).filter(keep))
  const before = Object.fromEntries(Object.entries(JSON.parse(atBase('messages/en.json'))).filter(([namespace]) => namespace !== 'Decision'))
  keepsStrings(client, before, 'client payload')
  assert.ok(!('SharePages' in client) && !('Decision' in client), 'the share and decision copy stays out of the client payload')
  // package.json allows the link-file goldens in `npm test` and the reviewed overrides. No dependency the
  // share pages ran on moves: every one main had keeps its exact range. Devon, 24 Nov 2026 (PR #68): later work may add
  // a dependency; changing or removing an existing one still fails here.
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')), basePkg = JSON.parse(atBase('package.json'))
  assert.equal(pkg.scripts.test, `${basePkg.scripts.test} app/.well-known/*/route.test.mjs`)
  for (const field of ['dependencies', 'devDependencies']) keepsEvery(pkg[field], omit(basePkg[field], RETIRED_DEPENDENCY), `package.json ${field}`)
  assert.deepEqual(omit({ ...pkg, scripts: { ...pkg.scripts, test: basePkg.scripts.test } }, 'dependencies', 'devDependencies'), omit({ ...basePkg, overrides: SECURITY_OVERRIDES }, 'dependencies', 'devDependencies'))
  // All other existing records must still match BASE. All additions also go through the rules below.
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')), baseLock = JSON.parse(atBase('package-lock.json'))
  const { packages: lockPackages, ...lockRest } = lock, { packages: basePackages, ...baseLockRest } = baseLock
  assert.deepEqual(lockRest, baseLockRest, 'package-lock.json header')
  const { '': root, ...installed } = lockPackages, { '': baseRoot, ...baseInstalled } = basePackages
  assertSecurityLockPins(installed)
  for (const key of RETIRED_LOCK_RECORDS) assert.ok(!(key in installed), `package-lock.json: ${key} was retired with ${RETIRED_DEPENDENCY}`)
  const expectedInstalled = omit(baseInstalled, ...Object.keys(SECURITY_LOCK_PINS), ...RETIRED_LOCK_RECORDS)
  for (const [key, flag] of Object.entries(REFLAGGED_LOCK_RECORDS)) expectedInstalled[key] = { ...expectedInstalled[key], ...flag }
  keepsEvery(installed, expectedInstalled, 'package-lock.json packages')
  // RM20616 controller (24 Nov 2026): an added package must stand apart from what main installed. It may not nest
  // inside an existing package except for the pinned balanced-match above. It may not be a peer or optional dependency (it
  // would change that package's resolution), and may not run an install script unless listed here.
  const INSTALL_SCRIPT_ALLOWED = []
  const baseKeys = Object.keys(baseInstalled)
  const packageName = key => key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length)
  for (const key of Object.keys(installed).filter(key => !(key in baseInstalled))) {
    assert.ok(key === NESTED_BALANCED_MATCH || !baseKeys.some(old => key.startsWith(`${old}/node_modules/`)), `package-lock.json: added ${key} nests inside an existing package`)
    const name = packageName(key)
    for (const [old, entry] of Object.entries(baseInstalled)) {
      for (const field of ['peerDependencies', 'peerDependenciesMeta', 'optionalDependencies']) {
        assert.ok(!(entry[field] && name in entry[field]), `package-lock.json: added ${name} is in ${old} ${field}`)
      }
    }
    assert.ok(!installed[key].hasInstallScript || INSTALL_SCRIPT_ALLOWED.includes(name), `package-lock.json: added ${name} runs an install script`)
  }
  for (const field of ['dependencies', 'devDependencies']) keepsEvery(root[field], omit(baseRoot[field], RETIRED_DEPENDENCY), `package-lock.json root ${field}`)
  assert.deepEqual(omit(root, 'dependencies', 'devDependencies'), omit(baseRoot, 'dependencies', 'devDependencies'), 'package-lock.json root package')
  // Fixtures: every line main had is still there, in order; the unit only adds lines.
  const added = addedLines(atBase('lib/website-fixtures.ts'), readFileSync('lib/website-fixtures.ts', 'utf8'))
  assert.ok(added, 'lib/website-fixtures.ts changes or removes a line main had')
})

// What the proxy does with a request, in terms a visitor could observe.
function answer(proxy, path, headers = {}) {
  const response = proxy(new NextRequest(`https://www.makanofficial.com${path}`, { headers: { host: 'www.makanofficial.com', 'x-forwarded-for': '192.0.2.10', ...headers } }))
  return { status: response.status, location: response.headers.get('location'), rewrite: response.headers.get('x-middleware-rewrite'), intl: response.headers.get('x-test-intl'), robots: response.headers.get('x-robots-tag'), cookie: response.headers.get('set-cookie') }
}
const PATHS = [
  '/', '/id', '/en', '/en/places/warung-bu-sri-abc123', '/places', '/id/places', '/places/warung-bu-sri-abc123', '/id/places/warung-bu-sri-abc123', '/places/warung-bu-sri-abc123?src=crown',
  '/places/warung-bu-sri-abc123/opengraph-image', '/id/places/warung-bu-sri-abc123/opengraph-image', '/places/Not-Canonical', '/meal/meal-0001', '/id/meal/meal-0001', '/meal/meal-0001?src=share',
  '/meal/meal-0001/extra', '/meal', `/u/dewi-l-${KEY}`, `/id/u/dewi-l-${KEY}`, `/u/dewi-l-${KEY}?src=share`, '/u', '/u/a/b', '/p/ChIJknownplace01', '/id/p/ChIJknownplace01', '/taste/abcdefghijkl/x', '/invite/abcdefghijkl',
  '/standings', '/id/standings/london', '/blog/x', '/id/blog/x', '/claim/x', '/verified',
]
// The internal addresses of the v2 pages. Never public: main has no such pages, and neither does a visitor of this branch.
const INTERNAL = ['/share-v2/places/warung-bu-sri-abc123', '/id/share-v2/meal/meal-0001', `/share-v2/u/dewi-l-${KEY}`, `/en/share-v2/u/dewi-l-${KEY}`, `/id/share-v2/u/dewi-l-${KEY}`, '/share-v2', '/share-v2/', '/SHARE-V2/u/x', '/Share-V2/meal/meal-0001', `/share-v2/u/dewi-l-${KEY}?x=1`,
  // Spelled so that it does not look like the internal address until the router reads it (U3 review, second pass).
  `/share%2Dv2/u/dewi-l-${KEY}`, `/share%2dv2/u/dewi-l-${KEY}`, `/%73hare-v2/u/dewi-l-${KEY}`, `/%53HARE%2DV2/u/dewi-l-${KEY}`, `/id/share%2Dv2/meal/meal-0001`, `/%69d/share-v2/meal/meal-0001`, `/en/%73%68%61%72%65%2D%76%32/places/warung-bu-sri-abc123`,
  `//share-v2/u/dewi-l-${KEY}`, `/id//share-v2/u/dewi-l-${KEY}`, `///en///share-v2//u/dewi-l-${KEY}`, `/sHaRe-V2/u/dewi-l-${KEY}`, `/ID/Share-V2/u/dewi-l-${KEY}`, `/x/%2e%2e/share-v2/u/dewi-l-${KEY}`, `/./share-v2/u/dewi-l-${KEY}`, `/id/./share%2Dv2/u/dewi-l-${KEY}`, `/share-v2%2Fu%2Fdewi-l-${KEY}`, '/share-v2/%E0%A4%A']

test('switch off: the proxy sends every address exactly where main\'s proxy sent it', { skip: !baseAvailable && 'commit 365a96e is not in this clone' }, () => {
  const main = lane({ env: {}, source: path => (path === 'proxy.ts' ? atBase('proxy.ts') : null) }).load('proxy.ts').proxy
  for (const env of [{}, { SHARE_V2_PAGES: '' }, { SHARE_V2_PAGES: '0' }, { SHARE_V2_PAGES: 'true' }, { SHARE_V2_PAGES: 'on' }]) {
    const now = lane({ env }).load('proxy.ts').proxy
    for (const path of PATHS) {
      // RM20773, 28 Nov 2026: a visit no longer sets the NEXT_LOCALE cookie (Devon: the site follows the visitor's
      // system language); everything else about the answer is unchanged.
      const noCookie = a => ({ ...a, cookie: a.cookie && /^NEXT_LOCALE=/.test(a.cookie) ? null : a.cookie })
      assert.deepEqual(answer(now, path), noCookie(answer(main, path)), `${path} with ${JSON.stringify(env)}`)
      assert.deepEqual(answer(now, path, { host: 'makanofficial.com' }), answer(main, path, { host: 'makanofficial.com' }), `apex ${path}`)
    }
  }
})

test('switch off: a share address is never rewritten to a v2 page, and nobody is rate limited', () => {
  const proxy = lane({ env: {} }).load('proxy.ts').proxy
  for (const path of PATHS) assert.doesNotMatch(String(answer(proxy, path).rewrite), /share-v2/, path)
  for (let i = 0; i < 80; i++) assert.notEqual(answer(proxy, `/u/dewi-l-${KEY}`).status, 429)
})

test('switch on: the three share addresses are served by the v2 pages, in both locales, and nothing else moves', () => {
  const on = lane({ env: { SHARE_V2_PAGES: '1' } }).load('proxy.ts').proxy
  const off = lane({ env: {} }).load('proxy.ts').proxy
  const served = { '/places/warung-bu-sri-abc123': '/en/share-v2/places/warung-bu-sri-abc123', '/id/places/warung-bu-sri-abc123': '/id/share-v2/places/warung-bu-sri-abc123',
    '/meal/meal-0001': '/en/share-v2/meal/meal-0001', '/id/meal/meal-0001': '/id/share-v2/meal/meal-0001',
    [`/u/dewi-l-${KEY}`]: `/en/share-v2/u/dewi-l-${KEY}`, [`/id/u/dewi-l-${KEY}`]: `/id/share-v2/u/dewi-l-${KEY}` }
  for (const [path, target] of Object.entries(served)) {
    const response = answer(on, path)
    assert.equal(response.status, 200, path)
    assert.equal(new URL(response.rewrite).pathname, target, path)
    assert.equal(response.location, null)
    assert.equal(response.robots, path.includes('/u/') ? 'noindex, follow' : null, path)
  }
  assert.equal(new URL(answer(on, '/places/warung-bu-sri-abc123?src=crown').rewrite).pathname, '/en/share-v2/places/warung-bu-sri-abc123')
  for (const path of PATHS.filter(path => !(path.split('?')[0] in served))) assert.deepEqual(answer(on, path), answer(off, path), path)
  // The canonical-host redirect still comes first.
  assert.equal(answer(on, '/meal/meal-0001', { host: 'makanofficial.com' }).status, 308)
})

test('PROFILE_PAGES=1 serves the profile page in both locales, and every other address goes where it goes today', () => {
  const on = lane({ env: { PROFILE_PAGES: '1' } }).load('proxy.ts').proxy
  const off = lane({ env: {} }).load('proxy.ts').proxy
  const served = { [`/u/dewi-l-${KEY}`]: `/en/share-v2/u/dewi-l-${KEY}`, [`/id/u/dewi-l-${KEY}`]: `/id/share-v2/u/dewi-l-${KEY}` }
  for (const [path, target] of Object.entries(served)) {
    assert.equal(new URL(answer(on, path).rewrite).pathname, target, path)
    assert.equal(answer(on, path).robots, 'noindex, follow', path)
  }
  for (const path of PATHS.filter(path => !(path.split('?')[0] in served))) assert.deepEqual(answer(on, path), answer(off, path), path)
})

test('an internal share-v2 address is never reachable directly, with the switch on or off: it gets what an unknown page gets', () => {
  for (const env of [{}, { SHARE_V2_PAGES: '0' }, { SHARE_V2_PAGES: '1' }]) {
    const proxy = lane({ env }).load('proxy.ts').proxy
    for (const path of INTERNAL) {
      const response = answer(proxy, path)
      // (Next redirects a trailing slash away before the proxy runs; the request object here keeps it.)
      assert.equal(new URL(response.rewrite).pathname.replace(/\/$/, ''), '/en/share-v2-unknown', `${path} with ${JSON.stringify(env)}`)
      assert.equal(new URL(response.rewrite).search, '', path)
      assert.equal(response.robots, 'noindex, nofollow', path)
      assert.equal(response.location, null, path)
    }
    // It is answered before anything else, so it can never be rate limited into or out of a profile.
    for (let i = 0; i < 80; i++) assert.equal(new URL(answer(proxy, `/share-v2/u/dewi-l-${KEY}`).rewrite).pathname, '/en/share-v2-unknown')
  }
  // There is no page at the address it is sent to.
  assert.throws(() => readFileSync('app/[locale]/share-v2-unknown/page.tsx'))
  const { isShareV2InternalPath } = lane().load('lib/share-v2-routes.ts')
  for (const path of ['/share-v2-unknown', '/en/share-v2-unknown', '/places/share-v2', '/u/share-v2', '/meal/share%2Dv2', '/share%252Dv2/u/x', '/', '/id', '/places/warung-bu-sri-abc123', `/u/dewi-l-${KEY}`]) assert.equal(isShareV2InternalPath(path), false, path)
  for (const path of INTERNAL) assert.equal(isShareV2InternalPath(path.split('?')[0]), true, path)
})

test('only the proxy\'s own rewrite carries the mark, and the mark is not something a visitor can send', () => {
  const requestHeader = (response, name) => response.headers.get(`x-middleware-request-${name}`)
  const call = (proxy, path, headers = {}) => proxy(new NextRequest(`https://www.makanofficial.com${path}`, { headers: { host: 'www.makanofficial.com', 'x-forwarded-for': '192.0.2.10', ...headers } }))
  const run = lane({ env: { SHARE_V2_PAGES: '1' } })
  const on = run.load('proxy.ts').proxy
  const { shareV2ProxyMark, isShareV2ProxyMark } = run.load('lib/share-v2-mark.ts')
  const mark = shareV2ProxyMark()
  assert.match(mark, /^[0-9a-f]{64}$/, 'a random value made when the server starts')
  assert.equal(shareV2ProxyMark(), mark)
  for (const guess of ['1', 'true', '', mark.slice(1), `${mark}0`, mark.toUpperCase(), null, undefined]) assert.equal(isShareV2ProxyMark(guess), false, String(guess))
  assert.equal(isShareV2ProxyMark(mark), true)
  for (const path of ['/places/warung-bu-sri-abc123', '/id/meal/meal-0001', `/u/dewi-l-${KEY}`]) {
    const response = call(on, path)
    assert.equal(requestHeader(response, 'x-makan-share-v2'), mark, path)
    assert.equal(requestHeader(response, 'x-next-intl-locale'), path.startsWith('/id/') ? 'id' : 'en', path)
    // It rides on the request the page sees, never on anything the visitor is sent.
    assert.equal(response.headers.get('x-makan-share-v2'), null, path)
  }
  // A request that arrives already carrying the header is answered as an unknown page, whatever it asks for and
  // whatever the header holds: the public addresses, the internal ones, and every other page.
  for (const env of [{}, { SHARE_V2_PAGES: '1' }]) {
    const proxy = lane({ env }).load('proxy.ts').proxy
    for (const value of ['1', mark, '']) {
      for (const path of [`/u/dewi-l-${KEY}`, '/places/warung-bu-sri-abc123', `/share-v2/u/dewi-l-${KEY}`, `/share%2Dv2/u/dewi-l-${KEY}`, '/', '/id/standings/london']) {
        const response = call(proxy, path, { 'x-makan-share-v2': value })
        assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname, '/en/share-v2-unknown', `${path} with ${JSON.stringify(value)}`)
        assert.equal(requestHeader(response, 'x-makan-share-v2'), null)
        assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
      }
    }
  }
  const off = lane({ env: {} }).load('proxy.ts').proxy
  assert.equal(requestHeader(call(off, '/places/warung-bu-sri-abc123'), 'x-makan-share-v2'), null)
  // The mark is in no file and no log line: it is only ever made in lib/share-v2-mark.ts and read through it.
  for (const file of ['proxy.ts', 'lib/share-page.ts', 'lib/share-v2-mark.ts']) assert.doesNotMatch(readFileSync(file, 'utf8'), /console\.[a-z]+\([^)]*(mark|Mark|headers)/, file)
})

test('switch on: one address cannot load profiles in a loop', () => {
  const proxy = lane({ env: { SHARE_V2_PAGES: '1' } }).load('proxy.ts').proxy
  let response
  for (let i = 0; i < 61; i++) response = answer(proxy, `/id/u/dewi-l-${KEY}`)
  assert.equal(response.status, 429)
  assert.equal(response.robots, 'noindex, follow')
  assert.equal(answer(proxy, '/places/warung-bu-sri-abc123').status, 200)
})

test('the route table takes only an exact share address', () => {
  const { shareV2Target } = lane().load('lib/share-v2-routes.ts')
  assert.deepEqual(shareV2Target('/id/u/dewi-k3f9q2x7'), { kind: 'profile', locale: 'id', path: '/id/share-v2/u/dewi-k3f9q2x7' })
  for (const path of INTERNAL) assert.equal(shareV2Target(path.split('?')[0]), null, path)
  for (const path of ['/', '/places', '/places/', '/places/x-abc123/', '/places/x-abc123/opengraph-image', '/places/UPPER-abc123', '/places/no-hash', '/en/places/x-abc123', '/id/id/meal/abcdefgh', '/meal/a%2Fb', '/meal/a.b', '/u/', '/u/..', '/constructor/x', '/toString/x', '/share-v2/u/x', 'places/x-abc123', '//places/x-abc123']) {
    assert.equal(shareV2Target(path), null, path)
  }
})

test('the fixture lane renders each v2 page in English and Bahasa with no database, and its gone states', async () => {
  const run = () => lane({ fixtures: true, env: { SHARE_V2_PAGES: '1' } })
  for (const locale of ['en', 'id']) {
    const t = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).SharePages
    const place = await run().page(PLACE_ROUTE, { locale, slug: 'kendal-street-kitchen-f10001' })
    assert.equal(place.thrown, null)
    for (const words of ['Kendal Street Kitchen', 'Harissa prawns', `${t.aRegular}, Maître d’`, t.whatPeopleAte, t.openInMakan]) assert.ok(place.html.includes(words), `${locale} place: ${words}`)
    assert.doesNotMatch(place.text, /Alex|makan_fixture/)
    const meal = await run().page(MEAL_ROUTE, { locale, id: 'fixture-public-meal' })
    for (const words of [t.mealBy.replace('{username}', 'makan_fixture'), 'Harissa prawns', 'Kendal Street Kitchen', t.openInMakan]) assert.ok(meal.html.includes(words), `${locale} meal: ${words}`)
    const profile = await run().page(PROFILE_ROUTE, { locale, slug: `alex-${KEY}` })
    for (const words of ['Alex', t.followPerson.replace('{name}', 'Alex'), 'data-meals=']) assert.ok(profile.html.includes(words), `${locale} profile: ${words}`)
    const empty = await run().page(PROFILE_ROUTE, { locale, slug: 'alex-00000000' })
    assert.ok(empty.html.includes('<h1>Alex</h1>')); assert.doesNotMatch(empty.html, /data-meals/)
    for (const [route, params] of [[MEAL_ROUTE, { id: 'fixture-private-meal' }], [MEAL_ROUTE, { id: 'unknown-meal-id' }], [PROFILE_ROUTE, { slug: 'gone-g0neg0ne' }], [PROFILE_ROUTE, { slug: 'held-hhhhhhhh' }]]) {
      const gone = await run().page(route, { locale, ...params })
      assert.ok(gone.html.includes(`<h1>${t.unavailable}</h1>`), `${locale} gone ${JSON.stringify(params)}`)
      assert.ok(gone.html.includes(t.getApp))
      assert.equal(gone.html.includes(t.mealGone), route === MEAL_ROUTE)
      assert.doesNotMatch(gone.text, /PRIVATE FIXTURE|Alex|prawns/)
    }
  }
})

test('every Share v2 string exists in both languages, a diner\'s meal is "makanan", and the new copy never reaches the client', () => {
  const en = JSON.parse(readFileSync('messages/en.json', 'utf8')).SharePages
  const id = JSON.parse(readFileSync('messages/id.json', 'utf8')).SharePages
  assert.deepEqual(Object.keys(id), Object.keys(en))
  assert.doesNotMatch(JSON.stringify(id), /momen makan/i)
  for (const file of ['components/share/ShareActions.tsx']) assert.doesNotMatch(readFileSync(file, 'utf8'), /useTranslations|next-intl/)
})
