"use client"

import Link from "next/link"
import { goToStoreWithLink, phoneKind } from "@/lib/carry-link"

/**
 * The helper invite page's store button (RM20616 helper link): on a phone, the phone's own store with the invite link
 * riding through the install (Play's referrer on Android, the clipboard and the app's Paste card on iPhone; lib/carry-link.ts).
 * Everywhere else, the /app page. It sends no event of its own: the site's click listener counts the press with the
 * page address redacted, and the link never goes to analytics.
 */
export default function HelperGetAppLink({ className, link, children }: { className: string; link: string; children: React.ReactNode }) {
  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (phoneKind() === "other") return
    event.preventDefault()
    // The venue team campaign: a helper joins a venue's team, as a claim page's join link does.
    void goToStoreWithLink(link, "claim")
  }
  return <Link href="/app" className={className} onClick={open}>{children}</Link>
}
