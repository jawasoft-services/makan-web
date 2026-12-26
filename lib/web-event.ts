// Devon, 2 Dec 2026: count website page views and every button and link pressed on our own
// server, because Google reports nothing for visits sent with analytics storage denied.
// Shared by the browser (website-analytics.ts, public/app-redirect.js) and /api/m: the same names
// and the same field filter on both sides, so the server keeps only what the browser was allowed to send.
// Devon, 10 Dec 2026 ("i want all analytics measured over all makan assets"): event names follow the
// app's snake_case scheme, and a field with a fixed set of values keeps only a value from that set.

export const EVENT_NAMES = [
  'page_view', 'store_cta_clicked', 'homepage_section_viewed', 'language_changed', 'android_waitlist_joined',
  'maitred_demo_step_selected', 'place_link_open_clicked', 'place_link_get_app_clicked', 'claim_link_get_app_clicked',
  'table_invite_open_app_clicked', 'element_clicked', 'share_landing_viewed', 'app_redirect_opened',
  'partner_form_submitted', 'contact_form_submitted', 'page_speed',
] as const

export const EVENT_FIELDS = [
  'location', 'surface', 'platform', 'locale', 'section', 'from', 'to', 'step', 'invite_state', 'kind', 'label', 'target',
  'link_kind', 'source', 'outcome',
  // page_speed (Devon, 11 Dec 2026): how fast the page a visit landed on loaded, in milliseconds,
  // and how much it shifted (cls). Numbers only, from the browser's own timing.
  'lcp', 'fcp', 'ttfb', 'inp', 'cls',
] as const

/** The `src=` tag the app puts on the links it shares. Any other value is dropped, never kept as typed. */
export const LINK_SOURCES = ['share', 'place', 'table', 'crown', 'email', 'whatsapp', 'qr'] as const
/** The kinds of shared link a visitor can land on (share_landing_viewed). */
export const LINK_KINDS = ['meal', 'place', 'dish', 'profile', 'invite', 'taste', 'claim', 'table_card'] as const
export const PLATFORMS = ['ios', 'android', 'other'] as const
/** A form's delivery result only: never what was typed. */
export const OUTCOMES = ['success', 'error'] as const
export const DEVICES = ['phone', 'tablet', 'computer'] as const

export type EventField = typeof EVENT_FIELDS[number]
export type LinkSource = typeof LINK_SOURCES[number]
export type LinkKind = typeof LINK_KINDS[number]
export type Device = typeof DEVICES[number]

export const eventKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9_]+/g, '_')

const KEYS = new Set<string>(EVENT_NAMES.map(eventKey))
const VALUE = /^[a-zA-Z0-9_#./ -]{1,64}$/
const PATH = /^\/[a-zA-Z0-9_./-]{0,119}$/
const HOST = /^[a-z0-9.-]{1,100}$/
const SOURCE = /^[a-zA-Z0-9_.-]{1,40}$/
const CHOICES: Partial<Record<EventField, ReadonlySet<string>>> = {
  source: new Set(LINK_SOURCES), link_kind: new Set(LINK_KINDS), platform: new Set(PLATFORMS), outcome: new Set(OUTCOMES),
}
const DEVICE_SET = new Set<string>(DEVICES)

/** Where a visit came from: the referring site's host and the campaign tags on our own links. Nothing about the person. */
export type VisitOrigin = { ref?: string, utm?: string, medium?: string, campaign?: string }

export type WebEvent = { e: string, p: string, device?: Device } & VisitOrigin & Partial<Record<EventField, string | number>>

/** The allowed fields of an event: a fixed-choice field keeps only a listed value, any other only a short plain value. */
export function cleanFields(raw: Record<string, unknown>): Partial<Record<EventField, string | number>> {
  const out: Partial<Record<EventField, string | number>> = {}
  for (const field of EVENT_FIELDS) {
    const value = raw[field]
    const choices = CHOICES[field]
    const keep = choices ? typeof value === 'string' && choices.has(value)
      : typeof value === 'number' && Number.isFinite(value) || typeof value === 'string' && VALUE.test(value)
    if (keep) out[field] = value as string | number
  }
  return out
}

/** Keeps a received event only if every part passes the browser's own filter; anything else is dropped. */
export function cleanWebEvent(raw: unknown): WebEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const body = raw as Record<string, unknown>
  if (typeof body.e !== 'string' || !KEYS.has(body.e) || typeof body.p !== 'string' || !PATH.test(body.p)) return null
  const out: WebEvent = { e: body.e, p: body.p, ...cleanFields(body) }
  if (typeof body.ref === 'string' && HOST.test(body.ref)) out.ref = body.ref
  for (const tag of ['utm', 'medium', 'campaign'] as const) {
    const value = body[tag]
    if (typeof value === 'string' && SOURCE.test(value)) out[tag] = value
  }
  if (typeof body.device === 'string' && DEVICE_SET.has(body.device)) out.device = body.device as Device
  return out
}

/** The origin of a visit, from the address it landed on, the browser's referrer and the site's own host. */
export function visitOrigin(search: string, referrer: string, ownHost: string): VisitOrigin {
  const out: VisitOrigin = {}
  try {
    const ref = referrer ? new URL(referrer).hostname : ''
    if (ref && ref !== ownHost && HOST.test(ref)) out.ref = ref
  } catch { /* no usable referrer */ }
  const params = new URLSearchParams(search)
  for (const [tag, name] of [['utm', 'utm_source'], ['medium', 'utm_medium'], ['campaign', 'utm_campaign']] as const) {
    const value = params.get(name)
    if (value && SOURCE.test(value)) out[tag] = value
  }
  return out
}

const SOCIAL = /(^|[._-])(instagram|ig|tiktok)([._-]|$)/i
const AD = /^(paid|boost|cpc|ads?)([._-]|$)/i
// Instagram and TikTok open links in their own browser, which names itself and often sends no referrer.
const SOCIAL_APP = /instagram|tiktok|musical_ly|bytedance|trill_/i

/** Whether a visit came from Instagram, TikTok or one of our ads: by its tags, its referrer or the app it opened in. */
export function fromSocialOrAd({ ref, utm, medium }: VisitOrigin, userAgent: string): boolean {
  return SOCIAL.test(utm ?? '') || SOCIAL.test(ref ?? '') || AD.test(medium ?? '') || SOCIAL_APP.test(userAgent)
}

/** The `src=` tag of a page address (`location.search`), if it is one the app sends. */
export function linkSource(search: string): LinkSource | undefined {
  const value = new URLSearchParams(search).get('src')
  return LINK_SOURCES.find(source => source === value)
}

/**
 * Phone, tablet or computer from the browser name; crawlers are not visitors and are not counted.
 * The browser runs this on its own user agent (App Hosting hands the server "Google" for every
 * request). public/app-redirect.js repeats these three patterns; lib/app-redirect.test.mjs keeps them equal.
 */
export function deviceClass(userAgent: string): Device | null {
  if (!userAgent || /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i.test(userAgent)) return null
  if (/ipad|tablet|android(?!.*mobile)/i.test(userAgent)) return 'tablet'
  return /mobi|iphone|android/i.test(userAgent) ? 'phone' : 'computer'
}
