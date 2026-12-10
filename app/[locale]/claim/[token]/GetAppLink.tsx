"use client"

import { track } from "@/lib/website-analytics"
import Link from "next/link"
import { APP_STORE_URL } from "@/lib/links"
import { playStoreUrl } from "@/lib/store-campaign"

/** One store button: the phone's own store on tap, the /app chooser everywhere else. */
export default function GetAppLink({ className, children }: { className: string; children: React.ReactNode }) {
  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    track("claim_link_get_app_clicked")
    const ua = navigator.userAgent
    const store = /android/i.test(ua) ? playStoreUrl("claim") : /iphone|ipad|ipod/i.test(ua) ? APP_STORE_URL : null
    if (!store) return
    event.preventDefault()
    window.location.href = store
  }
  // data-analytics-named: the press is counted once, by its own named event.
  return <Link href="/app" className={className} onClick={open} data-analytics-named="">{children}</Link>
}
