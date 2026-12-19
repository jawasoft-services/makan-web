"use client"

import StoreLink from "@/components/home/StoreLink"
import { carryOnClick } from "@/lib/phone-store"
import { placeCarryLink } from "@/lib/store-carry"

/**
 * RM20616 funnel audit (Devon, 19 Dec 2026, "Build, no Paste card"): the shared meal page's "Get Makan" carries the
 * meal's venue link (lib/store-carry.ts placeCarryLink) through the install, as the venue page's buttons do, so the
 * app opens on that venue instead of its home screen. StoreLink itself is unchanged (security pin,
 * scripts/share-v2-off.test.mjs); this only hands it the click. With no venue, it is StoreLink as before.
 */
export default function MealStoreLink({ placeId, className, children }: { placeId?: string | null; className?: string; children?: React.ReactNode }) {
  return <StoreLink location="meal" className={className} onStoreClick={carryOnClick(placeCarryLink(placeId), "meal")}>{children}</StoreLink>
}
