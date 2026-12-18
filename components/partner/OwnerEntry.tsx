'use client'

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { localizePath } from '@/i18n/paths'
import { FIELD_MAX } from '@/lib/api-validation'
import PartnerForm from '@/app/[locale]/partner/PartnerForm'
import FindRestaurant from '@/app/[locale]/partner/FindRestaurant'
import styles from './OperatorJourney.module.css'

type Entry = { restaurant: string; city: string; path: string }

function watchAddress(refresh: () => void) {
  window.addEventListener('popstate', refresh)
  return () => window.removeEventListener('popstate', refresh)
}

function requestedName() {
  return (new URLSearchParams(window.location.search).get('q') ?? '').trim().slice(0, FIELD_MAX.restaurant)
}

// Only the preview uses this wrapper. Keep the selected public route in memory.
// Editing the venue invalidates the selection without discarding the other fields.
export default function OwnerEntry({ children, founding, notice, availability }: {
  children?: ReactNode
  founding?: string
  notice: string
  availability: string
}) {
  const t = useTranslations('Partner')
  const r = useTranslations('PartnerRedesign')
  const locale = useLocale()
  const name = useSyncExternalStore(watchAddress, requestedName, () => '')
  const [selected, setVenue] = useState<Entry | null>(null)
  const venue = selected ?? { restaurant: name, city: '', path: '' }
  const claim = venue.path ? localizePath(locale, venue.path) : localizePath(locale, '/partner#find')
  const edit = (field: 'restaurant' | 'city', value: string) =>
    setVenue({ ...venue, [field]: value, path: '' })

  return <>
    <section id="find" className={styles.row}>
      <div>
        <h2>{founding || t('findTitle')}</h2>
        <p>{founding ? availability : t('findBody')}</p>
      </div>
      <div className={styles.interactive}>
        <FindRestaurant
          onChoose={founding ? result => setVenue({ restaurant: result.name, city: result.area, path: result.path }) : undefined}
          onManual={query => setVenue({ restaurant: query || venue.restaurant, city: '', path: '' })}
        />
      </div>
      <noscript><a className={styles.link} href={localizePath(locale, '/app')}>{t('findBody')}</a></noscript>
    </section>
    {children}
    <section id="enquire" className={styles.row}>
      <div>
        <h2>{r('enquire')}</h2>
        <p>{r('form_intro')}</p>
        {venue.path && <Link href={claim} prefetch={false} className={styles.link}>
          {t('findTitle')} · {venue.restaurant}
        </Link>}
        <p className={styles.note}>{notice}</p>
      </div>
      <div className={styles.interactive}>
        <PartnerForm preview={{ ...venue, onEdit: edit, claim, notice }} />
      </div>
      <noscript><a className={styles.link} href={localizePath(locale, '/contact')}>{r('enquire')}</a></noscript>
    </section>
  </>
}
