'use client'

import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { localizePath } from '@/i18n/paths'
import { appLinkOnClick, carryOnClick, usePhoneKind } from '@/lib/phone-store'
import { placeAppLink } from '@/lib/store-carry'
import { appStoreUrl, playStoreUrl, type StoreSurface } from '@/lib/store-campaign'

/**
 * The prototype's orange button with the page's own words, then both official store badges, App Store first.
 * The orange button opens the visitor's own phone's store.
 * Devon, 15 Dec 2026: "why is get on google play plastered everywhere ... but no app store?"
 * Presses are counted as store_cta_clicked by the site's one click listener, from data-surface.
 *
 * Funnel dissection (Devon, 18 Dec 2026, "Build 1, 2 and 4"): nineteen in twenty counted
 * visits are on a computer, where a store page is a dead end. A computer (and the server render) now goes to /app,
 * the homepage's QR code, as the "Get the app" tile does; a phone still opens its own store in a new tab. With
 * `carry` (a venue or claim link), a phone's press carries that link through the install.
 */
/** `badges={false}` keeps the orange button alone, for a hero that already has a second button (Hick's law). */
export default function StoreButtons({ location, children, badges = true, carry }: { location: StoreSurface; children: React.ReactNode; badges?: boolean; carry?: string }) {
  const t = useTranslations('Global')
  const locale = useLocale()
  const kind = usePhoneKind()
  const onClick = carryOnClick(carry, location)
  // On an iPhone the orange button is the venue's app link (B2); the store badges stay store links.
  const onOrange = appLinkOnClick(carry, placeAppLink(carry, location), onClick)
  const appPage = localizePath(locale, '/app')
  // A computer: every button opens /app (counted there as app_redirect_opened), never a store page.
  const link = (store: string, press = onClick) => kind === 'other'
    ? { href: appPage }
    : { href: store, 'data-surface': location, target: '_blank', rel: 'noopener', onClick: press }
  return <>
    <a className="btn or" {...link(kind === 'android' ? playStoreUrl(location) : appStoreUrl(location), onOrange)}>{children}</a>
    {badges ? <span className="pair">
      <a className="as" {...link(appStoreUrl(location))}><Image src="/redesign/app-store.svg" alt={t('downloadAppStore')} width={114} height={38} /></a>
      <a {...link(playStoreUrl(location))}><Image src="/redesign/google-play.png" alt={t('downloadGooglePlay')} width={145} height={56} /></a>
    </span> : null}
  </>
}
