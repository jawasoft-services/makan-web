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
/** `badges={false}` keeps the orange button alone, for a hero that already has a second button (Hick's law). */
export default function StoreButtons({ location, children, badges = true }: { location: StoreSurface; children: React.ReactNode; badges?: boolean }) {
  const t = useTranslations('Global')
  const store = usePhoneStoreUrl(location)
  return <>
    <a className="btn or" href={store} data-surface={location} target="_blank" rel="noopener">{children}</a>
    {badges ? <span className="pair">
      <a className="as" href={APP_STORE_URL} data-surface={location} target="_blank" rel="noopener"><Image src="/redesign/app-store.svg" alt={t('downloadAppStore')} width={114} height={38} /></a>
      <a href={playStoreUrl(location)} data-surface={location} target="_blank" rel="noopener"><Image src="/redesign/google-play.png" alt={t('downloadGooglePlay')} width={145} height={56} /></a>
    </span> : null}
  </>
}
