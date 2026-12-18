'use client'

import StoreLink from '@/components/home/StoreLink'
import { carryOnClick } from '@/lib/phone-store'
import type { StoreSurface } from '@/lib/store-campaign'

/**
 * The store badges (components/home/StoreLink, unchanged) with `carry` riding through a phone's install, for a server
 * page such as the table card (/r/<slug>) that cannot pass a click handler itself (Devon, 18 Dec 2026, "Build 1, 2 and 4").
 */
export default function CarryStoreLink({ location, size, carry }: { location: StoreSurface; size?: 'normal' | 'large' | 'compact'; carry?: string }) {
  return <StoreLink location={location} size={size} onStoreClick={carryOnClick(carry, location)} />
}
