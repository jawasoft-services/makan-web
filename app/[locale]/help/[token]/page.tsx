import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import styles from "@/components/standings/public-pages.module.css"
import titleStyles from "@/components/site/handoff-title.module.css"
import HelperGetAppLink from "./HelperGetAppLink"

/*
 * RM20616 helper link (Devon, 19 Dec 2026, "Helper link 404 (Rec.)"). A restaurant owner's "Invite with a link" in the
 * app (munchies-rn components/team/AddPersonScreen.tsx) shares https://makanofficial.com/help/<token>. With the app
 * installed, iOS opens that link in the app (apple-app-site-association); this page is where it lands without the app,
 * or on Android until the app's native build claims /help. The page makes no network call: the token is a bearer
 * token, so it goes only into the app link below and the link carried through install, never to analytics
 * (lib/analytics-url.ts redacts it from every page address), a log or an API. /help is English only, like /invite.
 */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/

// As the taste-match page (a key in the path): rendered per request, never cached, and no Referer leaves it.
// next.config.ts also sends Cache-Control: private, no-store and Referrer-Policy: no-referrer for /help/.
export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "You're invited to help on Makan",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function HelperInvitePage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params
  const valid = TOKEN_PATTERN.test(token)
  const t = await getTranslations({ locale, namespace: "Claim" })
  return (
    <div className={styles.page}>
      {/* The site header (with the Makan wordmark) sits above. */}
      <main id="main-content" className={styles.handoff}>
        <Image src="/redesign/food-noodles.svg" alt="" width={140} height={125} className={styles.statusArt} />
        {valid ? (
          <>
            <h1 className={`text-brand-ink ${titleStyles.title} ${titleStyles.compact}`}>You&apos;re invited to help on Makan</h1>
            <p className="mt-2 text-[1.0625rem] leading-relaxed text-brand-muted">
              Installing Makan now? Your invite comes with you: Makan opens it after setup. On iPhone, tap Paste when Makan asks.
            </p>
            <div className={styles.handoffActions}>
              {/* A universal link tapped on its own website stays in the browser, so this uses the app's scheme. */}
              <a href={`makanapp://help/${token}`} className={styles.primary}>Open in Makan</a>
              {/* The link exactly as the app shares it (munchies-rn functions/team/constants.js INVITE_LINK_BASE). */}
              <HelperGetAppLink className={styles.secondary} link={`https://makanofficial.com/help/${token}`}>{t("getApp")}</HelperGetAppLink>
            </div>
          </>
        ) : (
          <>
            <h1 className={`text-brand-ink ${titleStyles.title} ${titleStyles.compact}`}>This invite isn’t available</h1>
            <p className="mt-2 text-[1.0625rem] leading-relaxed text-brand-muted">The link may be incomplete. Ask your friend to share it again.</p>
            <div className={styles.handoffActions}>
              <Link href="/" className={styles.primary}>Go to Makan</Link>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
