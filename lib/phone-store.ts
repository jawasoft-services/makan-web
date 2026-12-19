import { useSyncExternalStore } from "react"
import { goToStoreWithLink, phoneKind } from "@/lib/carry-link"
import { appStoreUrl, playStoreUrl, type StoreSurface } from "@/lib/store-campaign"

const noSubscribe = () => () => {}

/**
 * The store of the visitor's own phone: Google Play on Android, the App Store anywhere else. The server render
 * and hydration use the App Store link, so they match; an Android phone gets its Play link straight after.
 * Devon, 15 Dec 2026: a word button beside the two store badges must not send an Android phone to Apple.
 */
export function usePhoneStoreUrl(location: StoreSurface): string {
  const android = useSyncExternalStore(noSubscribe, () => phoneKind() === "android", () => false)
  return android ? playStoreUrl(location) : appStoreUrl(location)
}

/**
 * The visitor's phone, or "other" on a computer. The server render and hydration say "other", so a page without
 * JavaScript, and a crawler, get the computer's link (/app, which still sends a phone to its store).
 */
export function usePhoneKind(): "android" | "ios" | "other" {
  return useSyncExternalStore(noSubscribe, phoneKind, () => "other" as const)
}

/**
 * A store link's press that carries `link` (a venue or claim link) through the install on a phone: in Play's referrer
 * on Android, copied for the app's Paste button on iPhone (lib/carry-link.ts). The site's click listener still counts
 * the press from data-surface first, in the capture phase. Without a link, or on a computer, the href is followed.
 */
export function carryOnClick(link: string | undefined, surface: StoreSurface) {
  if (!link) return undefined
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (phoneKind() === "other") return
    event.preventDefault()
    void goToStoreWithLink(link, surface)
  }
}

/**
 * An iPhone press of "+ Post a meal here" (Devon, 19 Dec 2026, B2): copies the venue link for the app's first-open
 * Paste card, then follows the venue's apex app link, which opens the app when it is installed and the App Store when
 * it is not (lib/store-carry.ts placeAppLink). Elsewhere, or without an app link, the button's own press runs.
 */
export function appLinkOnClick(link: string | undefined, appLink: string | undefined, fallback: ReturnType<typeof carryOnClick>) {
  if (!link || !appLink) return fallback
  return async (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (phoneKind() !== "ios") return fallback?.(event)
    event.preventDefault()
    try { await navigator.clipboard.writeText(link) } catch { /* the app link opens either way */ }
    window.location.href = appLink
  }
}
