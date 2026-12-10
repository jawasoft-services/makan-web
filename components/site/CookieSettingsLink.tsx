'use client'

import { useSyncExternalStore } from 'react'
import { OPEN_COOKIE_SETTINGS } from '@/lib/analytics-consent'
import { analyticsAllowed } from '@/lib/website-analytics'

/**
 * Footer "Cookie settings": reopens the cookie banner so a visitor can change their answer
 * (withdrawing consent must be as easy as giving it). It shows only where the banner can run, so
 * Do Not Track and Global Privacy Control visitors never get a link that does nothing.
 */
export default function CookieSettingsLink({ label }: { label: string }) {
  const shown = useSyncExternalStore(noSubscribe, () => analyticsAllowed(), () => false)
  if (!shown) return null
  return <li><button type="button" className="sf-link sf-button" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}>{label}</button></li>
}

const noSubscribe = () => () => {}
