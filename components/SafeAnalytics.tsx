'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { readConsent } from '@/lib/analytics-consent'
import { MEASUREMENT_ID, startWebsiteAnalytics, track } from '@/lib/website-analytics'
import { CLICKABLE, describeClick } from '@/lib/click-analytics'

export default function SafeAnalytics() {
  const pathname = usePathname()
  const lastPath = useRef<string | null>(null)
  useEffect(() => {
    if (!startWebsiteAnalytics(readConsent() === 'granted')) return
    if (!document.getElementById('makan-analytics')) {
      const script = document.createElement('script')
      script.id = 'makan-analytics'
      script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
      script.async = true
      script.referrerPolicy = 'origin'
      document.head.append(script)
    }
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
