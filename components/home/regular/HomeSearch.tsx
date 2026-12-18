'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useId, useMemo, useRef, useState } from 'react'
import { localizePath } from '@/i18n/paths'
import Image from 'next/image'
import { discoveryMatches, resultPath, singleRestaurant, type DiscoveryIndex } from '@/lib/home-discovery-search'
import { mealPhotoUrl } from '@/lib/photo'
import NativeIcon from './NativeIcon'
import styles from './HomeSearch.module.css'

type Props = Pick<DiscoveryIndex, 'picks'> & Partial<Omit<DiscoveryIndex, 'picks'>> & {
  locale: string
  directoryPath?: string
  initialQuery?: string
  map?: boolean
}

export default function HomeSearch({ locale, picks, destinations = [], unavailable = false, initialQuery = '', directoryPath = '/places', map }: Props) {
  const t = useTranslations('PlaceDirectory')
  const placeholder = locale === 'en' ? 'Search restaurants, dishes or cities' : t('placeholder')
  const explore = useTranslations('Redesign')('places')
  const guides = useTranslations('Redesign')('blog')
  const closeMenu = useTranslations('Nav')('closeMenu')
  const directory = localizePath(locale, directoryPath)
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [open, setOpen] = useState<'desktop' | 'mobile' | null>(null)
  const [value, setValue] = useState(initialQuery)
  const results = useRef<HTMLDivElement>(null)
  const matches = useMemo(() => discoveryMatches({ picks, destinations, unavailable }, value),
    [picks, destinations, unavailable, value])
  const rows = value.trim() ? matches.picks.slice(0, 8) : matches.picks.filter(pick => pick.dish).slice(0, 3)
  const links = matches.destinations.slice(0, value.trim() ? 6 : 3)
  const href = resultPath(directory, value, map)
  const destination = links[0]
  const showMessage = !rows.length && (unavailable || (!destination && Boolean(value.trim())))
  const status = rows.length ? t('results', { count: rows.length })
    : unavailable ? t('unavailable')
    : !value.trim() ? null
    : destination ? [destination.kind === 'guide' ? guides : explore, destination.label].join(' · ')
    : t('empty')

  function startSearch() {
    setOpen('mobile')
    dialog.current?.showModal()
    dialog.current?.querySelector('input')?.focus({ preventScroll: true })
  }

  function field(mode: 'mobile' | 'desktop') {
    const active = open === mode
    return (
      <div
        className={styles.field}
        onBlur={event => {
          if (mode === 'desktop' && !event.currentTarget.contains(event.relatedTarget)) setOpen(null)
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            if (mode === 'mobile') {
              dialog.current?.close()
              return
            }
            event.currentTarget.querySelector('input')?.focus()
            setOpen(null)
          }
        }}
      >
        <form
          role="search"
          className={styles.bar}
          action={directory}
          onSubmit={event => {
            const pick = singleRestaurant(matches, value)
            const first = results.current?.querySelector<HTMLAnchorElement>('a[data-restaurant]')
            if (pick && first) {
              event.preventDefault()
              first.click()
            }
          }}
        >
          {map && <input type="hidden" name="view" value="map" />}
          <NativeIcon name="search" />
          <input
            type="search"
            name="q"
            value={value}
            maxLength={120}
            autoComplete="off"
            autoCapitalize="none"
            aria-label={t('search')}
            placeholder={mode === 'mobile' ? t('search') : placeholder}
            aria-controls={active ? id : undefined}
            onFocus={() => setOpen(mode)}
            onClick={() => setOpen(mode)}
            onChange={event => { setValue(event.target.value); setOpen(mode) }}
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setOpen(mode)
                results.current?.querySelector('a')?.focus()
              }
            }}
          />
          <button type="submit" aria-label={t('search')}><NativeIcon name="arrow-forward" /></button>
        </form>
        {active && (
          <div id={id} ref={results} className={styles.results}>
            <div role="status" className={showMessage ? styles.message : styles.srOnly}>{status}</div>
            {rows.map(({ slug, name, dish, city, meal }) => (
              <Link key={slug} data-restaurant="" href={localizePath(locale, `/places/${slug}`)} prefetch={false} className={styles.result}>
                {meal && <Image src={mealPhotoUrl(meal, 96)} alt="" width={44} height={44} unoptimized />}
                <span><strong>{name}</strong>
                  {(dish || city) && <small>{[dish, city].filter(Boolean).join(' · ')}</small>}
                </span>
              </Link>
            ))}
            {links.map(item => (
              <a key={item.path} className={styles.result} href={item.kind === 'guide'
                ? localizePath(locale, item.path)
                : resultPath(localizePath(locale, item.path), value, map)}>
                <span><strong>{item.label}</strong><small>{item.kind === 'guide' ? guides : explore}</small></span>
              </a>
            ))}
            <Link href={href} prefetch={false} className={styles.explore}>{explore}</Link>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={styles.root}>
      <Link
        href={href}
        prefetch={false}
        className={`${styles.bar} ${styles.launch}`}
        aria-haspopup="dialog"
        onClick={event => {
          if (!dialog.current?.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          startSearch()
        }}
        onKeyDown={event => {
          if (!dialog.current?.showModal || event.ctrlKey || event.altKey || event.metaKey || event.key.length !== 1) return
          event.preventDefault()
          if (event.key !== ' ') setValue(event.key)
          startSearch()
        }}
      >
        <NativeIcon name="search" /><span>{value || placeholder}</span>
      </Link>
      <div className={styles.desktop}>{field('desktop')}</div>
      <dialog className={styles.dialog} ref={dialog} aria-label={t('search')} onClose={() => setOpen(null)}>
        {field('mobile')}
        <button type="button" className={styles.close} aria-label={closeMenu} onClick={() => dialog.current?.close()}>
          <NativeIcon name="close" />
        </button>
      </dialog>
    </div>
  )
}
