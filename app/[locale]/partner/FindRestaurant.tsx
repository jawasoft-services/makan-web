'use client'
/* eslint-disable @next/next/no-img-element -- result photos are 96px /api/photo resizes, sized by CSS */

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { localizePath } from '@/i18n/paths'

interface Result { name: string; area: string; path: string; meals?: number; rank?: { n: number; city: string } | null; photos?: string[] }

/**
 * RM20364 (E3) — search for your restaurant, then go to its claim page. "Can't find it?" keeps the enquiry form.
 *
 * With `cta` (the For restaurants hero, Devon, 17 Dec 2026, "one box, no dead end"): one field and one button. Most
 * restaurants are not on Makan yet, so the button always works: it fills the restaurant blank of the sign-up form at
 * #enquire and takes the owner there. A match still shows its claim link while they type. No "can't find it" line and
 * no "can't find that one" message, so the box never reads as a dead end.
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

  useEffect(() => {
    const trimmed = query.trim()
    const request = ++latest.current
    if (trimmed.length < 2) return
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/claim-search?q=${encodeURIComponent(trimmed)}`)
        if (!response.ok) throw new Error('search failed')
        const body = (await response.json()) as { results: Result[] }
        if (request === latest.current) { setResults(body.results); setFailed(false) }
      } catch {
        if (request === latest.current) { setResults(null); setFailed(true) }
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  // RM20773: the approved prototype's search (partner.html #find): one field, unboxed results.
  return (
    <form role="search" className={cta ? 'pt-funnel' : undefined} onSubmit={event => {
      event.preventDefault()
      if (cta) goToSignup(query.trim())
    }}>
      <div className="field">
        <label htmlFor="find-restaurant">{t('findLabel')}</label>
        <input
          id="find-restaurant"
          type="search"
          value={query}
          onChange={(event) => {
            const value = event.target.value
            latest.current += 1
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
          <ul className="pt-find-results">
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
      </div>
      {cta ? null : <p className="cant">{t('findCant')} <a href="#enquire" onClick={() => onManual?.(query.trim())}>{t('findCantCta')}</a></p>}
    </form>
  )
}

/** Hand the typed name to the sign-up form (PartnerForm listens for this event) and move to it. */
export function goToSignup(restaurant = '') {
  window.dispatchEvent(new CustomEvent('makan:partner-signup', { detail: { restaurant } }))
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById('enquire')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
}
