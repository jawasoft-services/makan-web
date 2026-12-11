'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { useReportWebVitals } from 'next/web-vitals'
import { readConsent } from '@/lib/analytics-consent'
import { recordPageSpeed, sendPageSpeed, startWebsiteAnalytics, trackClick, trackPageView } from '@/lib/website-analytics'
import { CLICKABLE } from '@/lib/click-analytics'

export default function SafeAnalytics() {
  const pathname = usePathname()
  const lastPath = useRef<string | null>(null)
  useEffect(() => {
    // Loads gtag.js only for a saved Allow; our own page count below runs either way (share and
    // handoff pages included, where Google never runs).
    if (!startWebsiteAnalytics(readConsent() === 'granted')) return
    if (lastPath.current !== pathname) {
      trackPageView()
      lastPath.current = pathname
    }
  }, [pathname])
  // Real loading speed of the landing page (lib/website-analytics), sent once when the page is hidden:
  // by then the browser has its final shift and tap-response numbers.
  useReportWebVitals(metric => recordPageSpeed(metric.name, metric.value))
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') sendPageSpeed() }
    document.addEventListener('visibilitychange', onHide)
    addEventListener('pagehide', sendPageSpeed)
    return () => { document.removeEventListener('visibilitychange', onHide); removeEventListener('pagehide', sendPageSpeed) }
  }, [])
  useEffect(() => {
    // Capture phase, so a link that navigates away is still recorded (gtag sends by beacon).
    const onClick = (event: MouseEvent) => {
      const el = event.target instanceof Element ? event.target.closest(CLICKABLE) : null
      if (el) trackClick(el)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  return null
}
