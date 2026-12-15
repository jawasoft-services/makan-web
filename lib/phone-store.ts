import { useSyncExternalStore } from "react"
import { phoneKind } from "@/lib/carry-link"
import { APP_STORE_URL } from "@/lib/links"
import { playStoreUrl, type StoreSurface } from "@/lib/store-campaign"

const noSubscribe = () => () => {}

/**
 * The store of the visitor's own phone: Google Play on Android, the App Store anywhere else. The server render
 * and hydration use the App Store link, so they match; an Android phone gets its Play link straight after.
 * Devon, 15 Dec 2026: a word button beside the two store badges must not send an Android phone to Apple.
 */
export function usePhoneStoreUrl(location: StoreSurface): string {
  const android = useSyncExternalStore(noSubscribe, () => phoneKind() === "android", () => false)
  return android ? playStoreUrl(location) : APP_STORE_URL
}
