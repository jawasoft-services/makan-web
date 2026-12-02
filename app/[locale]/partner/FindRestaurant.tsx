'use client'
/* eslint-disable @next/next/no-img-element -- result photos are 96px /api/thumb resizes, sized by CSS */

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { localizePath } from '@/i18n/paths'

interface Result { name: string; area: string; path: string; meals?: number; rank?: { n: number; city: string } | null; photos?: string[] }

/** RM20364 (E3) — search for your restaurant, then go to its claim page. "Can't find it?" keeps the enquiry form. */
export default function FindRestaurant() {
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
    <form role="search" onSubmit={event => event.preventDefault()}>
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
            if (value.trim().length < 2) { setResults(null); setFailed(false) }
          }}
          placeholder={t('findPlaceholder')}
          autoComplete="off"
          maxLength={60}
        />
      </div>
      <div aria-live="polite">
        {failed ? <p className="small">{t('findError')}</p> : null}
        {results && results.length === 0 ? <p className="small">{t('findNone')}</p> : null}
        {results && results.length > 0 ? (
          <ul className="pt-find-results">
            {results.map((result) => (
              <li key={result.path}>
                {/* Devon, 2 Dec 2026: show the owner their restaurant's own activity before they claim it. A venue with
                    no public meals shows no line at all. */}
                <Link className="pt-find-hit" href={localizePath(locale, result.path)}>
                  {result.photos?.length ? <span className="pt-find-photos" aria-hidden="true">{result.photos.map(src => <img key={src} src={src} alt="" width={44} height={44} loading="lazy" decoding="async" />)}</span> : null}
                  <span className="pt-find-text">
                    <b>{result.name}</b>{result.area ? <span>{result.area}</span> : null}
                    {result.meals ? <span className="pt-find-act">{[t('findMeals', { count: result.meals }), result.rank ? t('findRank', { rank: result.rank.n, city: result.rank.city }) : ''].filter(Boolean).join(' · ')}</span> : null}
                  </span>
                  <span className="pt-find-go" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <p className="cant">{t('findCant')} <a href="#enquire">{t('findCantCta')}</a></p>
    </form>
  )
}
