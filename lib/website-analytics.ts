import { redactAnalyticsUrl } from './analytics-url'
import { EVENT_FIELDS, EVENT_NAMES, eventKey } from './web-event'

export const MEASUREMENT_ID = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? ''

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    makanAnalyticsInitialized?: boolean
    [key: `ga-disable-${string}`]: boolean | undefined
  }
}

const events = new Set<string>(EVENT_NAMES)
const fields = new Set<string>(EVENT_FIELDS)
let firstView = true

export function analyticsAllowed(): boolean {
  if (typeof window === 'undefined' || !/^G-[A-Z0-9]+$/.test(MEASUREMENT_ID)
    || process.env.NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES === '1') return false
  if (window.navigator.doNotTrack === '1' || (window.navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return false
  return !/^\/(?:id\/)?(?:invite|taste|claim|u|m|p)(?:\/|$)/.test(window.location.pathname)
}

/**
 * Basic consent mode (Devon, 10 Dec 2026: "GA loads only after Allow"). analyticsGranted is the
 * visitor's saved answer to the cookie banner (lib/analytics-consent.ts). Until it is "granted",
 * Google gets nothing: no gtag.js request, no config and no events. Returns whether this page may be
 * counted at all (our own count in /api/m runs for every visitor it returns true for).
 */
export function startWebsiteAnalytics(analyticsGranted = false): boolean {
  if (typeof window === 'undefined') return false
  const allowed = analyticsAllowed()
  window[`ga-disable-${MEASUREMENT_ID}`] = !(allowed && analyticsGranted)
  if (!allowed) return false
  if (analyticsGranted && !window.makanAnalyticsInitialized) loadGoogleTag()
  return true
}

function googleActive(): boolean {
  return !!window.gtag && !!window.makanAnalyticsInitialized && !window[`ga-disable-${MEASUREMENT_ID}`]
}

// Runs once, only after Allow. Ad storage is always denied.
function loadGoogleTag(): void {
  window.dataLayer ??= []
  // The Google tag queue expects Arguments objects, not GTM array commands.
  // eslint-disable-next-line prefer-rest-params
  window.gtag ??= function () { window.dataLayer!.push(arguments) }
  window.gtag('consent', 'default', {
    analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  window.gtag('set', 'ads_data_redaction', true)
  window.gtag('set', 'url_passthrough', false)
  window.gtag('js', new Date())
  window.gtag('config', MEASUREMENT_ID, {
    send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    page_location: redactAnalyticsUrl(window.location.href), page_referrer: '', page_title: 'Makan',
  })
  window.makanAnalyticsInitialized = true
  if (!document.getElementById('makan-analytics')) {
    const script = document.createElement('script')
    script.id = 'makan-analytics'
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
    script.async = true
    script.referrerPolicy = 'origin'
    document.head.append(script)
  }
}

/**
 * Applies an answer given in the cookie banner on this page. Allow loads Google Analytics and sends
 * it this one page view (our own server already counted it). No thanks stops anything more going to
 * Google and deletes the Google Analytics cookies already set.
 */
export function setAnalyticsStorage(granted: boolean): void {
  if (!analyticsAllowed()) return
  if (granted) {
    if (googleActive()) return
    const loaded = !!window.makanAnalyticsInitialized
    startWebsiteAnalytics(true)
    if (loaded) window.gtag!('consent', 'update', { analytics_storage: 'granted' })
    window.gtag!('event', eventKey('page_view'), {
      send_to: MEASUREMENT_ID, page_location: redactAnalyticsUrl(window.location.href), page_referrer: '', page_title: 'Makan',
    })
  } else {
    if (window.makanAnalyticsInitialized) window.gtag?.('consent', 'update', { analytics_storage: 'denied' })
    startWebsiteAnalytics(false)
    clearAnalyticsCookies()
  }
}

// Google Analytics sets _ga and _ga_<id> on the widest domain it can (.makanofficial.com).
function clearAnalyticsCookies(): void {
  const host = window.location.hostname
  const domains = ['', host, `.${host.split('.').slice(-2).join('.')}`]
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0].trim()
    if (name !== '_ga' && !name.startsWith('_ga_')) continue
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ''}`
    }
  }
}

export function track(name: string, properties: Record<string, string | number | boolean | null> = {}): void {
  if (!events.has(name) || !analyticsAllowed()) return
  const safe = Object.fromEntries(Object.entries(properties).filter(([key, value]) => fields.has(key)
    && (typeof value === 'number' && Number.isFinite(value)
      || typeof value === 'string' && /^[a-zA-Z0-9_#./ -]{1,64}$/.test(value))))
  const page = redactAnalyticsUrl(window.location.href)
  if (googleActive()) {
    window.gtag!('event', eventKey(name), {
      ...safe, send_to: MEASUREMENT_ID, page_location: page, page_referrer: '', page_title: 'Makan',
    })
  }
  sendToMakan(eventKey(name), new URL(page).pathname, safe)
}

// Google gets nothing until the visitor allows it, so every event is also counted on our own
// server (/api/m), with or without consent. The first page view says where the visitor came from:
// the referring site's host only, and the utm_source campaign tag.
function sendToMakan(e: string, p: string, safe: Record<string, unknown>): void {
  const body: Record<string, unknown> = { ...safe, e, p }
  if (e === 'page_view' && firstView) {
    firstView = false
    try {
      const ref = document.referrer ? new URL(document.referrer).hostname : ''
      if (ref && ref !== window.location.hostname) body.ref = ref
    } catch { /* no usable referrer */ }
    const utm = new URLSearchParams(window.location.search).get('utm_source')
    if (utm) body.utm = utm
  }
  const json = JSON.stringify(body)
  if (!navigator.sendBeacon?.('/api/m', new Blob([json], { type: 'application/json' }))) {
    void fetch('/api/m', { method: 'POST', body: json, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {})
  }
}
