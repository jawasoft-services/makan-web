'use client'

import { APP_STORE_URL } from '@/lib/links'
import { carryOnClick, usePhoneKind } from '@/lib/phone-store'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'

/**
 * The "+N Get the app" tile's link (Devon, 18 Dec 2026, "Build 1, 2 and 8"). It went to /app, which is a meta refresh
 * to /#get, so a phone loaded two pages before the store. A phone now opens its own store directly (counted from
 * data-surface); a computer, and the server render, keep /app, where the homepage's QR code is. With `carry` (the
 * venue's or claim link), a phone's press carries it through the install (Devon, 18 Dec 2026, "Build 1, 2 and 4").
 */
export default function AppTileLink({ appPage, surface, label, carry, children }: { appPage: string; surface: StoreSurface; label: string; carry?: string; children: React.ReactNode }) {
  const kind = usePhoneKind()
  if (kind === 'other') return <a href={appPage} aria-label={label}>{children}</a>
  const store = kind === 'android' ? playStoreUrl(surface) : APP_STORE_URL
  return <a href={store} data-surface={surface} target="_blank" rel="noopener" onClick={carryOnClick(carry, surface)} aria-label={label}>{children}</a>
}
