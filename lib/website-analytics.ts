import { isHandoffPath, redactAnalyticsUrl, shareLinkKind } from './analytics-url'
import { describeClick, NAMED, storeTap } from './click-analytics'
import { EVENT_NAMES, cleanFields, deviceClass, eventKey, linkSource, visitOrigin, type LinkSource, type VisitOrigin } from './web-event'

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
let firstView = true
let landed = false
let source: LinkSource | undefined | null = null
let origin: VisitOrigin | null = null

/** A real build with its measurement stream set, not a fixture build. Read by app/[locale]/app/route.ts too. */
export const measurementConfigured = (): boolean =>
  /^G-[A-Z0-9]+$/.test(MEASUREMENT_ID) && process.env.NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES !== '1'

// Our own count runs on every page of a configured build unless the browser asks not to be tracked.
function measurable(): boolean {
  if (typeof window === 'undefined' || !measurementConfigured()) return false
  return !(window.navigator.doNotTrack === '1' || (window.navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)
}

/** Whether Google may run on this page: as measurable, but never on a share or handoff page (lib/analytics-url.ts). */
export function analyticsAllowed(): boolean {
  return measurable() && !isHandoffPath(window.location.pathname)
}

// The app's src= tag on the address this page was loaded from (share, place, table, crown...), kept for
// every event until the next full page load. Read once: anything not on the list is dropped.
function landingSource(): LinkSource | undefined {
  if (source === null) source = linkSource(window.location.search)
  return source
}

/** Where this visit came from, read once from the page it landed on and kept until the next full page load. */
export function landingOrigin(): VisitOrigin {
  origin ??= visitOrigin(window.location.search, document.referrer, window.location.hostname)
  return origin
}

/**
 * Basic consent mode (Devon, 10 Dec 2026: "GA loads only after Allow"). analyticsGranted is the
 * visitor's saved answer to the cookie banner (lib/analytics-consent.ts). Until it is "granted",
 * Google gets nothing: no gtag.js request, no config and no events, and on a share or handoff page it
 * gets nothing at all. Returns whether this page may be counted at all (our own count in /api/m runs
 * for every visitor it returns true for, on the share and handoff pages too).
 */
export function startWebsiteAnalytics(analyticsGranted = false): boolean {
  if (typeof window === 'undefined') return false
  const google = analyticsAllowed()
  window[`ga-disable-${MEASUREMENT_ID}`] = !(google && analyticsGranted)
  if (google && analyticsGranted && !window.makanAnalyticsInitialized) loadGoogleTag()
  return measurable()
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
      ...cleanFields({ source: landingSource() }),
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
  if (!events.has(name) || !measurable()) return
  const from = landingSource()
  const safe = cleanFields(from ? { ...properties, source: from } : properties)
  const page = redactAnalyticsUrl(window.location.href)
  if (analyticsAllowed() && googleActive()) {
    window.gtag!('event', eventKey(name), {
      ...safe, send_to: MEASUREMENT_ID, page_location: page, page_referrer: '', page_title: 'Makan',
    })
  }
  sendToMakan(eventKey(name), new URL(page).pathname, safe)
}

/**
 * One page view (SafeAnalytics calls this once per address). The first page of a visit that is a
 * shared link's page also sends share_landing_viewed: the kind of link and its src= tag, nothing else.
 */
export function trackPageView(): void {
  track('page_view')
  if (landed || !measurable()) return
  landed = true
  const kind = shareLinkKind(window.location.pathname, landingSource())
  if (kind) track('share_landing_viewed', { link_kind: kind })
}

/**
 * How fast the page a visit landed on really loaded on the visitor's own phone or computer (Devon,
 * 11 Dec 2026): Core Web Vitals from the browser, sent as one page_speed line when the page is first
 * hidden. Only the landing page counts: the browser measures a full page load, not a move inside the site.
 * Our own count only, never Google. No cookie and no ID, like every other line.
 */
const SPEED_KEYS: Record<string, string> = { LCP: 'lcp', FCP: 'fcp', TTFB: 'ttfb', INP: 'inp', CLS: 'cls' }
const speed: Record<string, number> = {}
let speedPage: string | null = null
let speedSent = false

export function recordPageSpeed(name: string, value: number): void {
  const key = SPEED_KEYS[name]
  if (!key || speedSent || !Number.isFinite(value) || value < 0) return
  speedPage ??= new URL(redactAnalyticsUrl(window.location.href)).pathname
  // Shift is a score (0.1 is Google's "good" line); the rest are milliseconds, capped at a minute.
  speed[key] = key === 'cls' ? Math.round(Math.min(value, 10) * 1000) / 1000 : Math.round(Math.min(value, 60_000))
}

export function sendPageSpeed(): void {
  if (speedSent || !speedPage || !Object.keys(speed).length || !measurable()) return
  speedSent = true
  sendToMakan('page_speed', speedPage, cleanFields(speed))
}

/**
 * One press anywhere on the page (SafeAnalytics' delegated listener): a store link is store_cta_clicked,
 * a control that sends its own named event is left to it, and anything else is element_clicked.
 */
export function trackClick(el: Element): void {
  if (el.getAttribute(NAMED) !== null) return
  const store = storeTap(el)
  if (store) track('store_cta_clicked', { ...store, locale: document.documentElement.lang })
  else track('element_clicked', describeClick(el, window.location.href))
}

// A crawler or an automated browser is not a visitor. The browser reads its own user agent: App
// Hosting hands the server "Google" for every request, so only the browser can tell devices apart.
function visitorDevice() {
  return window.navigator.webdriver ? null : deviceClass(window.navigator.userAgent ?? '')
}

// Google gets nothing until the visitor allows it, so every event is also counted on our own
// server (/api/m), with or without consent. The first page view and every store press say where the
// visit came from: the referring site's host only, and our links' utm_source, utm_medium and utm_campaign
// (Devon, 26 Dec 2026: "can we tell if a click has been sent from an ad or social media").
function sendToMakan(e: string, p: string, safe: Record<string, unknown>): void {
  const device = visitorDevice()
  if (!device) return
  const body: Record<string, unknown> = { ...safe, e, p, device }
  const from = landingOrigin()
  const landing = e === 'page_view' && firstView
  if (landing) firstView = false
  if (landing || e === 'store_cta_clicked') Object.assign(body, from)
  const json = JSON.stringify(body)
  if (!navigator.sendBeacon?.('/api/m', new Blob([json], { type: 'application/json' }))) {
    void fetch('/api/m', { method: 'POST', body: json, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {})
  }
}
