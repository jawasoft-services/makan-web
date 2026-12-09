// The visitor's answer to the cookie banner (Devon approved version f, 9 Dec 2026). It is kept in
// localStorage, not in a cookie, and expires after 12 months so the banner asks again.
// lib/website-analytics.ts never reads browser storage itself; callers pass the answer in.

export type AnalyticsConsent = 'granted' | 'denied'

export const CONSENT_KEY = 'makan-analytics-consent'
export const CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000
/** Window event that reopens the banner (the footer's Cookie settings link). */
export const OPEN_COOKIE_SETTINGS = 'makan:cookie-settings'

export function readConsent(now = Date.now()): AnalyticsConsent | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return null
    const { choice, at } = saved as { choice?: unknown, at?: unknown }
    if ((choice === 'granted' || choice === 'denied') && typeof at === 'number' && at <= now && now - at < CONSENT_MAX_AGE_MS) return choice
  } catch { /* storage blocked or unreadable: ask again */ }
  return null
}

export function saveConsent(choice: AnalyticsConsent, now = Date.now()): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, at: now }))
  } catch { /* storage blocked: the choice holds for this page only */ }
}
