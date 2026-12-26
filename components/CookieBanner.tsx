'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { OPEN_COOKIE_SETTINGS, readConsent, saveConsent } from '@/lib/analytics-consent'
import { analyticsAllowed, setAnalyticsStorage } from '@/lib/website-analytics'
import { siteHref } from './site/routes'

/**
 * The cookie banner, version f (Devon, 9 Dec 2026; boards and eye test in
 * strategy/website-direction-2026-11-25/consent-banner-20261209). It shows on pages where Google
 * Analytics may run until the visitor answers, and again when they press Cookie settings in the footer.
 * Both buttons are the same size: saying no must be as easy as saying yes.
 * Visitors with Do Not Track or Global Privacy Control never see it, because analytics never runs for them.
 */
export default function CookieBanner() {
  const t = useTranslations('Cookies')
  const locale = useLocale()
  usePathname() // re-render on client navigation, so excluded pages (invite, claim) hide the banner
  const [reopened, setReopened] = useState(false)
  const [, rerender] = useState(0)
  const allowRef = useRef<HTMLButtonElement>(null)
  const barRef = useRef<HTMLElement>(null)
  // Read on every render (cheap). The server snapshots hide the banner, so the first paint never flashes it.
  const allowed = useSyncExternalStore(noSubscribe, () => analyticsAllowed(), () => false)
  const saved = useSyncExternalStore(noSubscribe, () => readConsent(), () => 'unknown')

  useEffect(() => {
    const reopen = () => setReopened(true)
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen)
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen)
  }, [])

  // Opened from the footer link: move keyboard focus to the banner. On first show it never takes focus.
  useEffect(() => { if (reopened) allowRef.current?.focus() }, [reopened])

  const showing = allowed && (reopened || saved === null)
  // The install pop-up (components/home/InstallPopup) centres itself in the space above this strip, which floats
  // 24px off the bottom on wide screens. offsetTop ignores the strip's entry animation.
  useEffect(() => {
    const bar = barRef.current
    if (!showing || !bar) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => root.style.setProperty('--cookiebar-h', `${root.clientHeight - bar.offsetTop}px`))
    observer.observe(bar)
    return () => { observer.disconnect(); root.style.removeProperty('--cookiebar-h') }
  }, [showing])

  if (!showing) return null
  const choose = (granted: boolean) => {
    saveConsent(granted ? 'granted' : 'denied')
    setAnalyticsStorage(granted)
    setReopened(false)
    rerender(n => n + 1)
  }
  return <section ref={barRef} className="cookiebar" aria-labelledby="cookiebar-text">
    <p id="cookiebar-text">{t('message')}{' '}
      <Link href={`${siteHref(locale, '/privacy-policy')}#legal-section-7`}>{t('privacy')}</Link></p>
    <div className="cookiebar-row">
      <button ref={allowRef} type="button" className="cookiebar-yes" onClick={() => choose(true)}>{t('allow')}</button>
      <button type="button" className="cookiebar-no" onClick={() => choose(false)}>{t('decline')}</button>
    </div>
  </section>
}

const noSubscribe = () => () => {}
