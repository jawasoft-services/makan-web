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
  return !/^\/(?:id\/)?(?:invite|taste|claim|u|m|p|d)(?:\/|$)/.test(window.location.pathname)
}

export function startWebsiteAnalytics(): boolean {
  if (typeof window !== 'undefined') window[`ga-disable-${MEASUREMENT_ID}`] = !analyticsAllowed()
  if (!analyticsAllowed()) return false
  if (window.makanAnalyticsInitialized) return true
  window.dataLayer ??= []
  // The Google tag queue expects Arguments objects, not GTM array commands.
  // eslint-disable-next-line prefer-rest-params
  window.gtag ??= function () { window.dataLayer!.push(arguments) }
  window.gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  window.gtag('set', 'ads_data_redaction', true)
  window.gtag('set', 'url_passthrough', false)
  window.gtag('js', new Date())
  window.gtag('config', MEASUREMENT_ID, {
    send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    page_location: redactAnalyticsUrl(window.location.href), page_referrer: '', page_title: 'Makan',
  })
  window.makanAnalyticsInitialized = true
  return true
}

export function track(name: string, properties: Record<string, string | number | boolean | null> = {}): void {
  if (!events.has(name) || !analyticsAllowed() || !window.gtag) return
  const safe = Object.fromEntries(Object.entries(properties).filter(([key, value]) => fields.has(key)
    && (typeof value === 'number' && Number.isFinite(value)
      || typeof value === 'string' && /^[a-zA-Z0-9_#./ -]{1,64}$/.test(value))))
  const page = redactAnalyticsUrl(window.location.href)
  window.gtag('event', eventKey(name), {
    ...safe, send_to: MEASUREMENT_ID, page_location: page, page_referrer: '', page_title: 'Makan',
  })
  sendToMakan(eventKey(name), new URL(page).pathname, safe)
}

// Google reports nothing for visits sent with analytics storage denied, so every event is also
// counted on our own server (/api/m). The first page view says where the visitor came from:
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
