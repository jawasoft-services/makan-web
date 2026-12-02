// Devon, 2 Dec 2026: count website page views and every button and link pressed on our own
// server, because Google reports nothing for visits sent with analytics storage denied.
// Shared by the browser (website-analytics.ts) and /api/m: the same names and the same
// character filter on both sides, so the server keeps only what the browser was allowed to send.

export const EVENT_NAMES = [
  'page_view', 'Store CTA Clicked', 'App Store CTA Clicked', 'Google Play CTA Clicked',
  'Homepage Section Viewed', 'Language Changed', 'Android Waitlist Joined',
  'Maitre d Demo Step Selected', 'Place Link Open Clicked', 'Place Link Get App Clicked',
  'Claim Link Get App Clicked', 'Table Invite Open App Clicked', 'Element Clicked',
] as const

export const EVENT_FIELDS = ['location', 'locale', 'section', 'from', 'to', 'step', 'invite_state', 'kind', 'label', 'target'] as const

export const eventKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9_]+/g, '_')

const KEYS = new Set<string>(EVENT_NAMES.map(eventKey))
const VALUE = /^[a-zA-Z0-9_#./ -]{1,64}$/
const PATH = /^\/[a-zA-Z0-9_./-]{0,119}$/
const HOST = /^[a-z0-9.-]{1,100}$/
const SOURCE = /^[a-zA-Z0-9_.-]{1,40}$/

export type WebEvent = { e: string, p: string, ref?: string, utm?: string } & Partial<Record<typeof EVENT_FIELDS[number], string | number>>

/** Keeps a received event only if every part passes the browser's own filter; anything else is dropped. */
export function cleanWebEvent(raw: unknown): WebEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const body = raw as Record<string, unknown>
  if (typeof body.e !== 'string' || !KEYS.has(body.e) || typeof body.p !== 'string' || !PATH.test(body.p)) return null
  const out: WebEvent = { e: body.e, p: body.p }
  if (typeof body.ref === 'string' && HOST.test(body.ref)) out.ref = body.ref
  if (typeof body.utm === 'string' && SOURCE.test(body.utm)) out.utm = body.utm
  for (const field of EVENT_FIELDS) {
    const value = body[field]
    if (typeof value === 'number' && Number.isFinite(value) || typeof value === 'string' && VALUE.test(value)) out[field] = value
  }
  return out
}

/** Phone, tablet or computer from the browser name; crawlers are not visitors and are not counted. */
export function deviceClass(userAgent: string): 'phone' | 'tablet' | 'computer' | null {
  if (!userAgent || /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i.test(userAgent)) return null
  if (/ipad|tablet|android(?!.*mobile)/i.test(userAgent)) return 'tablet'
  return /mobi|iphone|android/i.test(userAgent) ? 'phone' : 'computer'
}
