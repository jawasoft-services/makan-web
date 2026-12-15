"use client"

import { useTranslations } from "next-intl"
import Image from "next/image"
import { APP_STORE_URL } from "@/lib/links"
import { usePhoneStoreUrl } from "@/lib/phone-store"
import { playStoreUrl, type StoreSurface } from "@/lib/store-campaign"

// The Play badge's PNG keeps a third of its height as clear space, so the App Store badge is drawn at about
// two thirds of the Play badge's box to look the same size.
const PLAY_HEIGHT = { normal: "sm:h-[4.5rem]", large: "sm:h-[5.25rem]", compact: "sm:h-[3.75rem]" } as const
const APPLE_HEIGHT = { normal: "sm:h-[3rem]", large: "sm:h-[3.5rem]", compact: "sm:h-[2.5rem]" } as const

/**
 * Both official store badges, App Store first, after the page's own words when it has any. The words open the
 * visitor's own phone's store (the App Store on a computer). Devon, 15 Dec 2026: "why is get on google play
 * plastered everywhere ... but no app store?" A press on any of them is counted once, as store_cta_clicked, by
 * the site's one click listener (lib/website-analytics.ts) from data-surface.
 */
export default function StoreLink({ location, className, children, size = "normal", onStoreClick }: { location: StoreSurface; className?: string; children?: React.ReactNode; size?: "normal" | "large" | "compact"; onStoreClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const t = useTranslations("Global")
  const store = usePhoneStoreUrl(location)
  const badge = "pointer-events-auto inline-flex min-h-11 items-center rounded-[10px] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current active:translate-y-0"
  return (
    <span data-store-buttons className="inline-flex max-w-full flex-wrap items-center justify-center gap-2">
      {children ? (
        <a href={store} data-surface={location} className={`min-h-11 ${className ?? ""}`} onClick={(event) => onStoreClick?.(event)}>
          {children}
        </a>
      ) : null}
      <span className="inline-flex items-center gap-2">
        <a href={APP_STORE_URL} data-surface={location} onClick={(event) => onStoreClick?.(event)} className={badge}>
          <Image src="/app-store-badge.svg" alt={t("downloadAppStore")} width={180} height={60} className={`h-[clamp(2rem,10.8vw,2.25rem)] w-auto ${APPLE_HEIGHT[size]}`} />
        </a>
        <a href={playStoreUrl(location)} data-surface={location} onClick={(event) => onStoreClick?.(event)} className={badge}>
          <Image src="/mockup-assets/google-play-badge.png" alt={t("downloadGooglePlay")} width={646} height={250} className={`h-[clamp(3rem,16.2vw,3.4rem)] w-auto ${PLAY_HEIGHT[size]}`} />
        </a>
      </span>
    </span>
  )
}
