'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'

/**
 * The prototype's store pair: an orange App Store button with the page's own words, then the Google Play badge.
 * Presses are counted as store_cta_clicked by the site's one click listener, from data-surface.
 */
export default function StoreButtons({ location, children }: { location: StoreSurface; children: React.ReactNode }) {
  const t = useTranslations('Global')
  return <>
    <a className="btn or" href={APP_STORE_URL} data-surface={location} target="_blank" rel="noopener">{children}</a>
    <a href={playStoreUrl(location)} data-surface={location} target="_blank" rel="noopener"><Image src="/redesign/google-play.png" alt={t('downloadGooglePlay')} width={145} height={56} /></a>
  </>
}
