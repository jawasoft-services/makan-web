'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { APP_STORE_URL } from '@/lib/links'
import { usePhoneStoreUrl } from '@/lib/phone-store'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'

/**
 * The prototype's orange button with the page's own words, then both official store badges, App Store first.
 * The orange button opens the visitor's own phone's store (the App Store on a computer).
 * Devon, 15 Dec 2026: "why is get on google play plastered everywhere ... but no app store?"
 * Presses are counted as store_cta_clicked by the site's one click listener, from data-surface.
 */
export default function StoreButtons({ location, children }: { location: StoreSurface; children: React.ReactNode }) {
  const t = useTranslations('Global')
  const store = usePhoneStoreUrl(location)
  return <>
    <a className="btn or" href={store} data-surface={location} target="_blank" rel="noopener">{children}</a>
    <span className="pair">
      <a className="as" href={APP_STORE_URL} data-surface={location} target="_blank" rel="noopener"><Image src="/redesign/app-store.svg" alt={t('downloadAppStore')} width={114} height={38} /></a>
      <a href={playStoreUrl(location)} data-surface={location} target="_blank" rel="noopener"><Image src="/redesign/google-play.png" alt={t('downloadGooglePlay')} width={145} height={56} /></a>
    </span>
  </>
}
