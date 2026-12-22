'use client'

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { appStoreUrl, playStoreUrl } from '@/lib/store-campaign'
import LocaleLink from './LocaleLink'
import { focusFind } from '@/app/[locale]/partner/FindRestaurant'
import { stripLocalePrefix } from '@/i18n/availability'
import { previewPath } from '@/i18n/preview-paths'
import { currentSection, siteHref } from './routes'

/**
 * The menu and close icons are one drawing: three lines that turn into the cross (site.css, "the menu button's
 * lines"). The sheet's close button sits exactly over the menu button, so opening the menu reads as one button
 * whose lines become the cross, and closing turns them back; each button keeps its own focus and dialog role.
 */
const MENU_ICON = <svg viewBox="0 0 24 24" aria-hidden="true"><path className="l1" d="M3 12h18" /><path className="l2" d="M3 12h18" /><path className="l3" d="M3 12h18" /></svg>

function subscribeToHash(change: () => void) {
  window.addEventListener('hashchange', change)
  return () => window.removeEventListener('hashchange', change)
}

/**
 * Header B (after A24) and the full-screen menu, from the approved prototype's kit.js: the logo, a small
 * centred nav with a dot under the current section, "Get Makan" in orange, and on narrow screens a
 * button that opens the menu as a circle growing from the button. SiteMotion turns the header cream
 * over dark chapters and moves it aside at the footer.
 */
export default function SiteHeader({ preview = false }: { preview?: boolean }) {
  const locale = useLocale()
  const pathname = usePathname()
  const t = useTranslations('Redesign')
  const nav = useTranslations('Nav')
  const site = useTranslations('Site')
  const global = useTranslations('Global')
  const partnerWords = useTranslations('PartnerRedesign')
  const sheet = useRef<HTMLDivElement>(null)
  const from = useRef<HTMLButtonElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const hash = useSyncExternalStore(subscribeToHash, () => location.hash, () => '')
  const path = stripLocalePrefix(pathname)
  const on = preview
    ? path === '/maitre-d' ? 'maitre-d'
      : path === '/makan-pro' ? 'partner'
      : path.startsWith('/how-it-works') ? 'app'
      : currentSection(pathname)
    : currentSection(pathname, hash)
  const current = (key: 'app' | 'maitre-d' | 'partner') => on === key
    ? key === 'maitre-d' && !preview ? 'location' : 'page'
    : undefined
  const home = siteHref(locale, '/')
  // Hick's law on the For restaurants pages (Devon, 17 Dec 2026): the header's one button is the owner's next step,
  // "Get Pro free", in place of the diners' app button (computers) and the For restaurants link that would only reload
  // the page (phones). It goes to the search for the owner's restaurant, where the claim starts, with the cursor in the
  // box (Devon, 18 Dec 2026, "Point to claim"); the sign-up form stays the search's fallback.
  const owners = path === '/partner' || path.startsWith('/partner/')
  const links: [string, string, 'app' | 'maitre-d' | 'partner'][] = [
    [t('theapp'), preview ? previewPath(locale, '/how-it-works') : home, 'app'],
    ['Maître d’', (preview ? previewPath : siteHref)(locale, '/maitre-d'), 'maitre-d'],
    [t('partner'), siteHref(locale, '/partner'), 'partner'],
  ]

  const close = useCallback((returnFocus = true) => {
    const el = sheet.current
    if (!el || !el.classList.contains('open')) return
    el.classList.remove('open')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { if (!el.classList.contains('open')) el.hidden = true }, reduce ? 0 : 300)
    if (returnFocus) from.current?.focus()
  }, [])

  const open = (button: HTMLButtonElement) => {
    const el = sheet.current
    if (!el) return
    const r = button.getBoundingClientRect()
    el.style.setProperty('--mx', `${r.left + r.width / 2}px`)
    el.style.setProperty('--my', `${r.top + r.height / 2}px`)
    from.current = button
    window.clearTimeout(timer.current)
    el.hidden = false
    void el.offsetWidth
    el.classList.add('open')
    window.setTimeout(() => el.querySelector<HTMLButtonElement>('.hx-close')?.focus(), 50)
  }

  // Escape closes; Tab stays inside the open menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const el = sheet.current
      if (!el?.classList.contains('open')) return
      if (event.key === 'Escape') { close(); return }
      if (event.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>('a[href],button')]
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [close])

  // A new page closes the menu without stealing focus back to the button.
  useEffect(() => { close(false) }, [pathname, close])
  // An English-only page can link to a page that has a Bahasa version, without a page load (lib/system-language.ts).
  useEffect(() => { window.makanLanguage?.() }, [pathname])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return <>
    <header className="hx">
      <Link className="hx-logo" href={home} aria-label={site('home')}><Image className="lo" src="/redesign/logo-orange.svg" alt="Makan" width={168} height={40} loading="eager" /><Image className="lw" src="/redesign/logo.svg" alt="" width={168} height={40} /></Link>
      <nav className="hx-nav" aria-label={site('sections')}>
        {links.map(([label, href, key]) => <Link key={key} href={href} className={on === key ? 'on' : undefined} aria-current={current(key)}>{label}</Link>)}
      </nav>
      <LocaleLink preview={preview} samePageOnly className="hx-lang hx-lang-wide" />
      {owners ? <a className="hx-get" href="#find" onClick={focusFind}>{partnerWords('get_pro')}</a>
        : preview ? <a className="hx-get" href={previewPath(locale, '/app')}>{t('app')}</a>
        : <Link className="hx-get" href={siteHref(locale, '/app')}>{t('app')}</Link>}
      {/* Phones: the restaurant link beside the menu button, so owners see it without opening the menu (home page
          persona audit, Devon's picks, 16 Dec 2026). Computers already show it in the centred nav. */}
      {owners ? <a className="hx-rest hx-pro" href="#find" onClick={focusFind}>{partnerWords('get_pro')}</a>
        : <Link className="hx-rest" href={siteHref(locale, '/partner')} aria-current={current('partner')}>{t('partner')}</Link>}
      <LocaleLink preview={preview} samePageOnly className="hx-lang hx-lang-phone" />
      <button className="hx-burger" type="button" aria-label={nav('openMenu')} aria-controls="hxsheet" aria-haspopup="dialog" onClick={event => open(event.currentTarget)}>{MENU_ICON}</button>
    </header>
    <div ref={sheet} className="hx-sheet" id="hxsheet" hidden role="dialog" aria-modal="true" aria-label={nav('menu')}>
      <div className="hx-sheet-top">
        <Link className="hx-logo" href={home} aria-label={site('home')} onClick={() => close(false)}><Image src="/redesign/logo-orange.svg" alt="Makan" width={168} height={40} /></Link>
        <button className="hx-close" type="button" aria-label={nav('closeMenu')} onClick={() => close()}>{MENU_ICON}</button>
      </div>
      <nav className="hx-big" aria-label={nav('menu')}>
        {links.map(([label, href, key]) => <Link key={key} href={href} aria-current={current(key)} onClick={() => close(false)}>{label}</Link>)}
        {preview ? <a href={previewPath(locale, '/app')} onClick={() => close(false)}>{t('app')}</a>
          : <Link href={siteHref(locale, '/app')} onClick={() => close(false)}>{t('app')}</Link>}
      </nav>
      <div className="hx-sheet-foot">
        <div className="hx-stores">
          <a href={appStoreUrl('menu')} data-surface="menu" target="_blank" rel="noopener"><Image src="/redesign/app-store.svg" alt={global('downloadAppStore')} width={132} height={44} /></a>
          <a href={playStoreUrl('menu')} data-surface="menu" target="_blank" rel="noopener"><Image src="/redesign/google-play.png" alt={global('downloadGooglePlay')} width={114} height={44} /></a>
        </div>
        <LocaleLink preview={preview} className="hx-langlink" />
      </div>
    </div>
  </>
}
