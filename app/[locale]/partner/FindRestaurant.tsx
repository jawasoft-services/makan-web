'use client'
/* eslint-disable @next/next/no-img-element -- result photos are 96px /api/photo resizes, sized by CSS */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { localizePath } from '@/i18n/paths'

interface Result { name: string; area: string; path: string; meals?: number; rank?: { n: number; city: string } | null; photos?: string[] }

/**
 * RM20364 (E3) — search for your restaurant, then go to its claim page. "Can't find it?" keeps the enquiry form.
 *
 * With `cta` (the For restaurants hero, Devon, 17 Dec 2026, "one box, no dead end"): one field and one button. A match
 * shows its claim link while the owner types. Devon, 18 Dec 2026 ("Point to claim"): the button points to the claim,
 * with the sign-up form at #enquire as the fallback. With no name yet it puts the cursor in the box; with matches on
 * screen it moves to the first one (its link opens the claim page) and "Can't find it?" under them leads to the form;
 * when the search finds nothing, or fails, the button fills the form's restaurant blank and takes the owner there, as
 * before. No "can't find that one" message, so the box never reads as a dead end.
 */
export default function FindRestaurant({ onChoose, onManual, cta }: {
  onChoose?: (result: Result) => void
  onManual?: (name: string) => void
  cta?: string
} = {}) {
  const t = useTranslations('Partner')
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[] | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)
  // The last name the search answered for (null results when it failed), and a name "Get Pro free" was pressed on
  // before its answer came: the button acts on that answer when it lands.
  const answer = useRef<{ name: string; found: Result[] | null } | null>(null)
  const waiting = useRef('')
  const field = useRef<HTMLInputElement>(null)
  const hits = useRef<HTMLUListElement>(null)
  const [toHits, setToHits] = useState(0)

  // "Get Pro free" with the search's answer: the first match, else the sign-up form with the typed name.
  const toClaim = useCallback((found: Result[] | null, name: string) => {
    if (found?.length) setToHits(n => n + 1)
    else goToSignup(name)
  }, [])

  useEffect(() => { if (toHits) hits.current?.querySelector('a')?.focus() }, [toHits])

  useEffect(() => {
    const trimmed = query.trim()
    const request = ++latest.current
    if (trimmed.length < 2) return
    const timer = setTimeout(async () => {
      let found: Result[] | null = null
      try {
        const response = await fetch(`/api/claim-search?q=${encodeURIComponent(trimmed)}`)
        if (!response.ok) throw new Error('search failed')
        found = ((await response.json()) as { results: Result[] }).results
      } catch { /* shown as failed below */ }
      if (request !== latest.current) return
      setResults(found); setFailed(!found)
      answer.current = { name: trimmed, found }
      if (waiting.current === trimmed) { waiting.current = ''; toClaim(found, trimmed) }
    }, 250)
    return () => clearTimeout(timer)
  }, [query, toClaim])

  // RM20773: the approved prototype's search (partner.html #find): one field, unboxed results.
  return (
    <form role="search" className={cta ? 'pt-funnel' : undefined} onSubmit={event => {
      event.preventDefault()
      if (!cta) return
      const name = query.trim()
      if (name.length < 2) field.current?.focus()
      else if (answer.current?.name !== name) waiting.current = name
      else toClaim(answer.current.found, name)
    }}>
      <div className="field">
        <label htmlFor="find-restaurant">{t('findLabel')}</label>
        <input
          ref={field}
          id="find-restaurant"
          type="search"
          value={query}
          onChange={(event) => {
            const value = event.target.value
            latest.current += 1
            waiting.current = ''
            setQuery(value)
            if (onManual || value.trim().length < 2) { setResults(null); setFailed(false) }
          }}
          placeholder={t('findPlaceholder')}
          autoComplete="off"
          maxLength={60}
        />
        {cta ? <button className="btn or" type="submit">{cta}</button> : null}
      </div>
      <div aria-live="polite">
        {failed && !cta ? <p className="small">{t('findError')}</p> : null}
        {results && results.length === 0 && !cta ? <p className="small">{t('findNone')}</p> : null}
        {results && results.length > 0 ? (
          <ul className="pt-find-results" ref={hits}>
            {results.map((result) => (
              <li key={result.path}>
                {/* Devon, 2 Dec 2026: show the owner their restaurant's own activity before they claim it. A venue with
                    no public meals shows no line at all. */}
                <Link className="pt-find-hit" prefetch={onManual ? false : undefined}
                  href={onChoose ? '#enquire' : localizePath(locale, result.path)}
                  onClick={onChoose ? () => onChoose(result) : undefined}>
                  {result.photos?.length ? <span className="pt-find-photos" aria-hidden="true">{(onManual ? result.photos.slice(0, 1) : result.photos).map(src => <img key={src} src={src} alt="" width={44} height={44} loading="lazy" decoding="async" />)}</span> : null}
                  <span className="pt-find-text">
                    <b>{result.name}</b>{result.area ? <span>{result.area}</span> : null}
                    {/* Devon, 17 Dec 2026 ("it's already yours"): only where diners have posted public meals here. Prepared claim links
                        can carry a 0 count while their public photos show, so either one counts. */}
                    {cta && (result.meals || result.photos?.length) ? <span className="pt-find-act pt-find-posting">{t('findPosting')}</span> : null}
                    {!onManual && result.meals ? <span className="pt-find-act">{[t('findMeals', { count: result.meals }), result.rank ? t('findRank', { rank: result.rank.n, city: result.rank.city }) : ''].filter(Boolean).join(' · ')}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {/* The form stays the fallback (Devon, 18 Dec 2026, "Point to claim"): with matches on screen the button moves
            to them, so this existing line is the way to the form when none of them is the owner's. */}
        {cta && results?.length ? <p className="cant">{t('findCant')} <a href="#enquire" onClick={event => { event.preventDefault(); goToSignup(query.trim()) }}>{t('findCantCta')}</a></p> : null}
      </div>
      {cta ? null : <p className="cant">{t('findCant')} <a href="#enquire" onClick={() => onManual?.(query.trim())}>{t('findCantCta')}</a></p>}
    </form>
  )
}

/**
 * "Get Pro free" outside the hero (header, Free and Pro, step 1; Devon, 18 Dec 2026, "Point to claim"): a link to the
 * search at #find. SmoothScroll (or the browser, without scripts) scrolls there; the click also puts the cursor in the box.
 */
export function FindLink({ className, children }: { className?: string; children: React.ReactNode }) {
  return <a className={className} href="#find" onClick={focusFind}>{children}</a>
}

/** Put the cursor in the hero's search box without jumping: the link's own scroll moves the page. */
export function focusFind() {
  document.getElementById('find-restaurant')?.focus({ preventScroll: true })
}

/** Hand the typed name to the sign-up form (PartnerForm listens for this event) and move to it. */
export function goToSignup(restaurant = '') {
  window.dispatchEvent(new CustomEvent('makan:partner-signup', { detail: { restaurant } }))
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById('enquire')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
}
