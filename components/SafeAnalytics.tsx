'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { readConsent } from '@/lib/analytics-consent'
import { startWebsiteAnalytics, track } from '@/lib/website-analytics'
import { CLICKABLE, describeClick } from '@/lib/click-analytics'

export default function SafeAnalytics() {
  const pathname = usePathname()
  const lastPath = useRef<string | null>(null)
  useEffect(() => {
    // Loads gtag.js only for a saved Allow; our own page count below runs either way.
    if (!startWebsiteAnalytics(readConsent() === 'granted')) return
    if (lastPath.current !== pathname) {
      track('page_view')
      lastPath.current = pathname
    }
  }, [pathname])
  useEffect(() => {
    // Capture phase, so a link that navigates away is still recorded (gtag sends by beacon).
    const onClick = (event: MouseEvent) => {
      const el = event.target instanceof Element ? event.target.closest(CLICKABLE) : null
      if (el) track('Element Clicked', describeClick(el, window.location.href))
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  return null
}
