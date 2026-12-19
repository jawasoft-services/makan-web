import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/links"
import { appStoreUrl, storeCampaign, type StoreSurface } from "@/lib/store-campaign"

/*
 * RM20333 — carrying a Makan link through install. The app's first-open handoff reads the Play Store
 * referrer (`l=<encoded Makan link>`) on Android, and offers Apple's Paste button on iPhone for a link
 * copied just before the App Store opens. Used by the restaurant/dish page and the table-invite page.
 */

/**
 * The Play Store listing that hands `link` to the installed app as its install referrer. With a `surface`, the
 * referrer also carries that button's campaign pairs (lib/store-campaign.ts), so Play Console still counts the install
 * by campaign; the app reads only the `l=` pair (munchies-rn utils/firstOpenLink.ts targetFromPlayReferrer).
 */
export function playUrlWithLink(link: string, surface?: StoreSurface): string {
  const pairs = [...(surface ? [storeCampaign(surface)] : []), `l=${encodeURIComponent(link)}`]
  return `${GOOGLE_PLAY_URL}&referrer=${encodeURIComponent(pairs.join("&"))}`
}

/** The phone the visitor is on, from its user agent. */
export function phoneKind(): "android" | "ios" | "other" {
  const ua = navigator.userAgent
  return /android/i.test(ua) ? "android" : /iphone|ipad|ipod/i.test(ua) ? "ios" : "other"
}

/** Sends the visitor to the store of their phone with `link` riding along; false when this is not a phone. */
export async function goToStoreWithLink(link: string, surface?: StoreSurface): Promise<boolean> {
  const kind = phoneKind()
  if (kind === "other") return false
  if (kind === "android") {
    window.location.href = playUrlWithLink(link, surface)
    return true
  }
  try { await navigator.clipboard.writeText(link) } catch { /* the store opens either way */ }
  window.location.href = surface ? appStoreUrl(surface) : APP_STORE_URL
  return true
}
