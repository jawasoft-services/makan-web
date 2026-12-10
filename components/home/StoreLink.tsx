"use client"

import { useTranslations } from "next-intl"
import Image from "next/image"
import { APP_STORE_URL } from "@/lib/links"
import { playStoreUrl, type StoreSurface } from "@/lib/store-campaign"

/**
 * Every App Store CTA includes its Google Play counterpart. A press on either is counted once, as
 * store_cta_clicked, by the site's one click listener (lib/website-analytics.ts) from data-surface.
 */
export default function StoreLink({ location, className, children, size = "normal", onStoreClick }: { location: StoreSurface; className?: string; children: React.ReactNode; size?: "normal" | "large" | "compact"; onStoreClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const t = useTranslations("Global")
  return (
    <span data-store-buttons className="inline-flex max-w-full flex-wrap items-center justify-center gap-2">
      <a href={APP_STORE_URL} data-surface={location} className={`min-h-11 ${className ?? ""}`} onClick={(event) => onStoreClick?.(event)}>
        {children}
      </a>
      <a href={playStoreUrl(location)} data-surface={location} onClick={(event) => onStoreClick?.(event)} className="pointer-events-auto inline-flex min-h-11 items-center rounded-[10px] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current active:translate-y-0">
        <Image src="/mockup-assets/google-play-badge.png" alt={t("downloadGooglePlay")} width={646} height={250} className={`h-[clamp(3rem,16.2vw,3.4rem)] w-auto ${size === "large" ? "sm:h-[5.25rem]" : size === "compact" ? "sm:h-[3.75rem]" : "sm:h-[4.5rem]"}`} />
      </a>
    </span>
  )
}
