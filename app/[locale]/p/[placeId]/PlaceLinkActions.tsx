"use client"

import Link from "next/link"
import { track } from "@/lib/website-analytics"
import { goToStoreWithLink, phoneKind } from "@/lib/carry-link"
import { playStoreUrl } from "@/lib/store-campaign"

const ANDROID_PACKAGE = "com.makanofficial.makanapp"

interface Props {
  /** The canonical https link to this restaurant or dish (what the app opens). */
  link: string
  /** The same destination as an app-scheme path, e.g. p/<placeId>/<dishId>. */
  appPath: string
  openLabel: string
  getLabel: string
  className: { primary: string; secondary: string }
}

/**
 * "Open in Makan" and "Get Makan". A universal link tapped on its own website stays in the browser, so
 * Open uses an Android intent (package-pinned, falling back to the store) and the app scheme on iPhone.
 * Get Makan carries the link through install: on Android in the Play referrer, on iPhone on the clipboard
 * for the app's first-open Paste button.
 */
export default function PlaceLinkActions({ link, appPath, openLabel, getLabel, className }: Props) {
  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    track("place_link_open_clicked")
    if (phoneKind() !== "android") return
    event.preventDefault()
    const { host, pathname } = new URL(link)
    const fallback = encodeURIComponent(playStoreUrl("place-link"))
    window.location.href = `intent://${host}${pathname}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`
  }

  const get = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    track("place_link_get_app_clicked")
    if (phoneKind() === "other") return
    event.preventDefault()
    await goToStoreWithLink(link)
  }

  return (
    <>
      {/* data-analytics-named: each press is counted once, by its own named event. */}
      <a href={`makanapp://${appPath}`} onClick={open} className={className.primary} data-analytics-named="">{openLabel}</a>
      <Link href="/app" onClick={get} className={className.secondary} data-analytics-named="">{getLabel}</Link>
    </>
  )
}
