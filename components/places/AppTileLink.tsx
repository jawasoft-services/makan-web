'use client'

import { useSyncExternalStore } from 'react'
import { phoneKind } from '@/lib/carry-link'
import { APP_STORE_URL } from '@/lib/links'
import { playStoreUrl, type StoreSurface } from '@/lib/store-campaign'

const noSubscribe = () => () => {}

/**
 * The "+N Get the app" tile's link (Devon, 18 Dec 2026, "Build 1, 2 and 8"). It went to /app, which is a meta refresh
 * to /#get, so a phone loaded two pages before the store. A phone now opens its own store directly (counted from
 * data-surface); a computer, and the server render, keep /app, where the homepage's QR code is.
 */
export default function AppTileLink({ appPage, surface, label, children }: { appPage: string; surface: StoreSurface; label: string; children: React.ReactNode }) {
  const kind = useSyncExternalStore(noSubscribe, phoneKind, () => 'other' as const)
  if (kind === 'other') return <a href={appPage} aria-label={label}>{children}</a>
  const store = kind === 'android' ? playStoreUrl(surface) : APP_STORE_URL
  return <a href={store} data-surface={surface} target="_blank" rel="noopener" aria-label={label}>{children}</a>
}
