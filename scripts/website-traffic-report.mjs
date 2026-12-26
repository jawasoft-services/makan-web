#!/usr/bin/env node
// Website traffic and clicks from our own count (/api/m writes one "makan_web_event" log line per
// page view or press). Read-only: it reads Cloud Logging with your gcloud login and prints tables.
//   node scripts/website-traffic-report.mjs            last 7 days
//   node scripts/website-traffic-report.mjs --days 30  (Cloud Logging keeps 30 days)
// ponytail: reads every line in the window; past ~200k events a day, route the log to BigQuery instead.
import { execFileSync } from 'node:child_process'

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback }
const days = Math.min(30, Math.max(1, Number(arg('days', '7')) || 7))
const project = arg('project', 'munchies-expo')

const raw = execFileSync('gcloud', ['logging', 'read', 'jsonPayload.message="makan_web_event"', `--project=${project}`,
  `--freshness=${days}d`, '--limit=1000000', '--format=json(timestamp,jsonPayload.makan_web_event)'], { maxBuffer: 1 << 30, encoding: 'utf8' })
// Lines written before 10 Dec 2026 used the older names; read them under today's (lib/web-event.ts).
const LEGACY = {
  app_store_cta_clicked: { e: 'store_cta_clicked', platform: 'ios' },
  google_play_cta_clicked: { e: 'store_cta_clicked', platform: 'android' },
  maitre_d_demo_step_selected: { e: 'maitred_demo_step_selected' },
}
const current = row => LEGACY[row.e] ? { ...row, ...LEGACY[row.e], surface: row.surface ?? row.location } : row
const rows = JSON.parse(raw || '[]').map(entry => current({ day: entry.timestamp.slice(0, 10), ...entry.jsonPayload.makan_web_event }))

const count = (items, key) => [...items.reduce((map, item) => map.set(key(item), (map.get(key(item)) ?? 0) + 1), new Map())]
  .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
const table = (title, pairs, limit = 20) => {
  console.log(`\n## ${title}\n`)
  if (!pairs.length) return console.log('(none)')
  for (const [name, n] of pairs.slice(0, limit)) console.log(`${String(n).padStart(7)}  ${name}`)
}

const views = rows.filter(row => row.e === 'page_view')
const clicks = rows.filter(row => row.e === 'element_clicked')
console.log(`# makanofficial.com, last ${days} days (${project})\n`)
console.log(`Page views: ${views.length}   Button and link presses: ${clicks.length}   Other named events: ${rows.length - views.length - clicks.length}`)
console.log('Unique visitors are not counted: there is no cookie or visitor ID.')
table('Page views by day', count(views, row => row.day).sort((a, b) => a[0].localeCompare(b[0])), 31)
table('Top pages', count(views, row => row.p))
table('Where visits came from (first page of a visit)', count(views.filter(row => row.ref || row.utm), row => row.utm ? `${row.ref ?? 'direct'} (utm_source=${row.utm})` : row.ref))
// A single landing can carry both signals. Neither tells us how often ChatGPT cited a page.
const chatgptHosts = new Set(['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com'])
const chatgptViews = views.filter(row => row.utm === 'chatgpt.com' || chatgptHosts.has(row.ref))
// Group sensitive destinations (including deletion help), share links and unknown paths together.
const publicLanding = /^\/(?:id|(?:id\/)?(?:maitre-d|partner(?:\/bali)?|story|manifesto|press|support|contact|privacy-policy|tos|places(?:\/(?:(?:city|area)\/)?[a-z0-9-]+)?|(?:blog|standings)(?:\/[a-z0-9-]+)?))?$/
table(`ChatGPT-referred page views by landing page (${chatgptViews.length} total)`,
  count(chatgptViews, row => publicLanding.test(row.p) ? row.p : 'Other pages'), Infinity)
table('Device', count(views, row => row.device))
// Lines written before 10 Dec 2026 (about 23:00 UTC) all say "computer": the server guessed the device then.
// Page kind: the first part of the address, so every restaurant page counts as /places/*.
const pageKind = path => { const bare = path.replace(/^\/id(?=\/|$)/, '') || '/'; const [first, second] = bare.split('/').slice(1); return !first ? '/' : second ? `/${first}/*` : `/${first}` }
const byKind = new Map()
for (const row of views) { const kind = pageKind(row.p); const tally = byKind.get(kind) ?? { phone: 0, tablet: 0, computer: 0 }; tally[row.device ?? 'computer']++; byKind.set(kind, tally) }
console.log('\n## Phone and computer by page kind\n')
console.log('  phone  tablet  computer  page')
for (const [kind, t] of [...byKind].sort((a, b) => (b[1].phone + b[1].tablet + b[1].computer) - (a[1].phone + a[1].tablet + a[1].computer)).slice(0, 20)) {
  console.log(`${String(t.phone).padStart(7)} ${String(t.tablet).padStart(7)} ${String(t.computer).padStart(9)}  ${kind}`)
}
// page_speed (from 11 Dec 2026): real loading speed of the page a visit landed on. Medians and the
// slowest quarter (p75, Google's yardstick). Good: LCP under 2500 ms, CLS under 0.1, INP under 200 ms.
const speeds = rows.filter(row => row.e === 'page_speed')
const quantile = (values, q) => { const v = values.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : '-' }
console.log('\n## Real loading speed (page_speed): median / p75\n')
if (!speeds.length) console.log('(none)')
else {
  console.log('  visits  device    LCP ms         FCP ms         TTFB ms        INP ms       CLS            page')
  const groups = new Map()
  for (const row of speeds) { const key = `${row.device ?? 'computer'}\t${pageKind(row.p)}`; groups.set(key, [...(groups.get(key) ?? []), row]) }
  for (const [key, list] of [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 20)) {
    const [device, kind] = key.split('\t')
    const cell = field => `${quantile(list.map(r => r[field]), 0.5)} / ${quantile(list.map(r => r[field]), 0.75)}`.padEnd(14)
    console.log(`${String(list.length).padStart(8)}  ${device.padEnd(8)}  ${cell('lcp')} ${cell('fcp')} ${cell('ttfb')} ${cell('inp')} ${cell('cls')} ${kind}`)
  }
}
table('Shared-link tag (src=) on page views', count(views.filter(row => row.source), row => row.source))
table('Shared links landed on (kind, src=)', count(rows.filter(row => row.e === 'share_landing_viewed'), row => `${row.link_kind}${row.source ? ` (src=${row.source})` : ''}`))
table('/app redirects (store, src=)', count(rows.filter(row => row.e === 'app_redirect_opened'), row => `${row.platform}${row.source ? ` (src=${row.source})` : ''}`))
table('Store button presses (store, surface)', count(rows.filter(row => row.e === 'store_cta_clicked'), row => `${row.platform} ${row.surface ?? 'other'}`), 40)
// From 26 Dec 2026 a store press also says where the visit came from, and landings name the ad or campaign.
const cameFrom = row => [row.utm ?? row.ref ?? 'direct or unknown', row.medium, row.campaign].filter(Boolean).join(' / ')
table('Store button presses by where the visit came from', count(rows.filter(row => row.e === 'store_cta_clicked'), cameFrom), 40)
table('Landings with a campaign (source / medium / campaign)', count(views.filter(row => row.medium || row.campaign), cameFrom), 40)
const popup = rows.filter(row => row.surface === 'home-popup' || row.section === 'install-popup')
table('Install pop-up (shown, pressed)', count(popup, row => row.e === 'store_cta_clicked' ? `pressed ${row.platform}` : 'shown'))
table('Forms sent (form, outcome)', count(rows.filter(row => row.e.endsWith('_form_submitted')), row => `${row.e.replace('_form_submitted', '')} ${row.outcome}`))
table('Language', count(views, row => (row.p.startsWith('/id/') || row.p === '/id' ? 'Bahasa' : 'English')))
table('Top buttons and links pressed', count(clicks, row => `${row.kind} "${row.label || '(no label)'}"${row.target ? ` -> ${row.target}` : ''}`), 40)
table('Presses by page', count(clicks, row => row.p))
table('Other named events', count(rows.filter(row => row.e !== 'page_view' && row.e !== 'element_clicked' && row.e !== 'page_speed'), row => row.e))
