"use client"

import { track } from "@/lib/website-analytics"
import Link from "next/link"
import { APP_STORE_URL } from "@/lib/links"
import { playStoreUrl } from "@/lib/store-campaign"
import { goToStoreWithLink, phoneKind } from "@/lib/carry-link"

/**
 * One store button: the phone's own store on tap, the /app chooser everywhere else. With `link` (the venue's claim
 * link, with any join), the link rides through the install (RM20616 venue onboarding D, B3 web half): on Android in
 * Play's referrer beside the claim campaign, on iPhone copied just before the App Store opens. The press is counted
 * by its own named event only; the link never goes to analytics.
 */
export default function GetAppLink({ className, link, children }: { className: string; link?: string; children: React.ReactNode }) {
  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    track("claim_link_get_app_clicked")
    const kind = phoneKind()
    if (kind === "other") return
    event.preventDefault()
    if (link) void goToStoreWithLink(link, "claim")
    else window.location.href = kind === "android" ? playStoreUrl("claim") : APP_STORE_URL
  }
  // data-analytics-named: the press is counted once, by its own named event.
  return <Link href="/app" className={className} onClick={open} data-analytics-named="">{children}</Link>
}
