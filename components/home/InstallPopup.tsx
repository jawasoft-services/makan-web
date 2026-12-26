'use client'

/* eslint-disable @next/next/no-img-element -- plain <img>: the icon is already sized (images are unoptimised site-wide). */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePhoneStoreUrl } from '@/lib/phone-store'
import { deviceClass, fromSocialOrAd } from '@/lib/web-event'
import { landingOrigin, track } from '@/lib/website-analytics'
import styles from './InstallPopup.module.css'

/**
 * The install pop-up (Devon, 26 Dec 2026: "why dont we add a popup to install makan?", "make it a modal in the middle
 * of the screen", "leave a gap between cookie one and the download makan one", then design 1 of six; boards in
 * output/website-install-bar-20261226).
 *
 * Only for phone visitors from Instagram, TikTok or one of our ads: Google can mark a page down for showing a pop-up to
 * people who came from search. One press opens the store of the visitor's own phone, in the same tab, because the
 * browsers inside Instagram and TikTok can block a new one. It shows once per page load; nothing is stored.
 * The cookie strip stays usable below it, so the rest of the page is made inert instead of using aria-modal.
 */
let closed = false
let counted = false
const noSubscribe = () => () => {}
const wanted = () => !closed && deviceClass(navigator.userAgent) === 'phone' && fromSocialOrAd(landingOrigin(), navigator.userAgent)

export default function InstallPopup({ line, download, close }: { line: string; download: string; close: string }) {
  // The server snapshot is false, so crawlers and the first paint get the page unchanged.
  const eligible = useSyncExternalStore(noSubscribe, wanted, () => false)
  const [open, setOpen] = useState(true)
  const store = usePhoneStoreUrl('home-popup')
  const root = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const showing = eligible && open
  const dismiss = () => { closed = true; setOpen(false) }
  // The link must still be on the page when the browser follows it, so the card goes a moment after the press.
  const pressed = () => { setTimeout(dismiss, 600) }

  useEffect(() => {
    if (!showing) return
    const page = document.documentElement
    const before = document.activeElement
    page.classList.add('install-popup-open')
    const behind = [...document.body.children].filter((el): el is HTMLElement =>
      el instanceof HTMLElement && el !== root.current && !el.inert && !el.classList.contains('cookiebar') && el.tagName !== 'SCRIPT')
    for (const el of behind) el.inert = true
    card.current?.focus({ preventScroll: true })
    if (!counted) { counted = true; track('homepage_section_viewed', { section: 'install-popup', locale: page.lang }) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { closed = true; setOpen(false) } }
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('keydown', onKey)
      page.classList.remove('install-popup-open')
      for (const el of behind) el.inert = false
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [showing])

  if (!showing) return null
  return (
    <div ref={root}>
      <div className={styles.dim} onClick={dismiss} aria-hidden="true" />
      <div ref={card} className={styles.card} role="dialog" aria-labelledby="install-popup-line" tabIndex={-1}>
        <img className={styles.icon} src="/press/makan-app-icon-256.png" alt="" width={76} height={76} />
        <p className={styles.name}>Makan</p>
        <h2 id="install-popup-line" className={styles.line}>{line}</h2>
        <a className={styles.go} href={store} data-surface="home-popup" onClick={pressed}>{download}</a>
        <button type="button" className={styles.x} aria-label={close} onClick={dismiss}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" /></svg>
        </button>
      </div>
    </div>
  )
}
