import { reviewPage } from "@/i18n/preview-paths"
import createMiddleware from "next-intl/middleware"
import { defineRouting } from "next-intl/routing"
import { NextRequest, NextResponse } from "next/server"
import { isIndonesianRoute, stripLocalePrefix } from "@/i18n/availability"
import { LANG_COOKIE, routing } from "@/i18n/routing"
import { authActionResponse } from "@/lib/auth-action-proxy"
import { ownerEmailLinksOn, ownerEmailLinkTarget } from "@/lib/owner-email-links"
import { rateLimited } from "@/lib/rate-limit"
import { varyOnLanguage } from "@/lib/vary-language"
import { appLinkStoreUrl } from "@/lib/store-carry"
import { profilePagesOn, shareV2PagesOn } from "@/lib/share-v2"
import { SHARE_V2_PROXY_HEADER, shareV2ProxyMark } from "@/lib/share-v2-mark"
import { invitedTarget, isShareV2InternalPath, shareV2Target, type ShareV2Target } from "@/lib/share-v2-routes"

const localizedMiddleware = createMiddleware(routing)
const englishOnlyMiddleware = createMiddleware(
  defineRouting({
    locales: ["en"],
    defaultLocale: "en",
    localePrefix: "never",
    localeDetection: false,
  }),
)

/**
 * RM20616 A12 U3 — serves a Share v2 page at its public address. Only reached with SHARE_V2_PAGES on.
 * The page lives under the internal `share-v2` segment, so the visitor's address does not change.
 * A person's page is never indexed, and one address cannot load profiles in a loop (RM20603).
 */
function shareV2Response(request: NextRequest, target: ShareV2Target) {
  const profile = target.kind === "profile"
  if (profile && rateLimited(request, "public-profile", { burst: 60, perMinute: 30 })) {
    return new NextResponse(null, { status: 429, headers: { "Retry-After": "2", "X-Robots-Tag": "noindex, follow" } })
  }
  const url = request.nextUrl.clone()
  url.pathname = target.path
  const headers = new Headers(request.headers)
  headers.set("X-NEXT-INTL-LOCALE", target.locale)
  // The mark a v2 page requires (lib/share-v2-mark.ts). Set here and nowhere else; never logged, never in a response.
  headers.set(SHARE_V2_PROXY_HEADER, shareV2ProxyMark())
  const response = NextResponse.rewrite(url, { request: { headers } })
  if (profile || target.kind === "invited") response.headers.set("X-Robots-Tag", "noindex, follow")
  return response
}

/**
 * Canonical-host consolidation: permanently redirect the apex (non-www) host
 * to the canonical www host while preserving path and query.
 */
export function proxy(request: NextRequest) {
  // iPhone restore, part 2 (Devon, 19 Dec 2026, B2): "+ Post a meal here" on an iPhone is an app link to
  // makanofficial.com/p/<placeId>?get=<surface>. It reaches the site only when the app is not installed, so it goes
  // straight to the App Store, on either host, in one hop. Every other address is answered exactly as before.
  const store = appLinkStoreUrl(request.nextUrl.pathname, request.nextUrl.searchParams)
  if (store) {
    const response = NextResponse.redirect(store, 302)
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }

  const host = request.headers.get("host") ?? ""
  const forwardedHost = request.headers.get("x-forwarded-host") ?? ""

  if (host === "makanofficial.com" || forwardedHost === "makanofficial.com") {
    return NextResponse.redirect(
      new URL(
        `${request.nextUrl.pathname}${request.nextUrl.search}`,
        "https://www.makanofficial.com",
      ),
      308,
    )
  }

  const { pathname } = request.nextUrl

  // RM20616 A12 U3 — the internal share-v2 addresses are never public, with the switch on or off. A
  // direct request gets what any unknown page gets (the site's 404), so the rate limit, the
  // `X-Robots-Tag` and the public address can never be skipped. So does any request that arrives
  // already carrying the proxy's mark header: the proxy's own rewrite does not come back through
  // here, so a mark on an incoming request was put there by the visitor.
  if (request.headers.has(SHARE_V2_PROXY_HEADER) || isShareV2InternalPath(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/en/share-v2-unknown"
    url.search = ""
    const response = NextResponse.rewrite(url)
    response.headers.set("X-Robots-Tag", "noindex, nofollow")
    return response
  }

  // RM20616 A10 unit 10 — the account-email action page (/auth/action, /id/auth/action). Answered
  // before the locale rules, which would otherwise send /id/auth/action to English.
  const authAction = authActionResponse(request)
  if (authAction) return authAction

  // English is served unprefixed, so /en/... is only ever an old link or an
  // old index entry. next-intl would strip the prefix with a 307, which tells
  // Google to keep the prefixed URL and keep crawling it (Search Console,
  // 2026-09-05: six "Page with redirect"). 308 consolidates it instead.
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const url = request.nextUrl.clone()
    url.pathname = stripLocalePrefix(pathname)
    return NextResponse.redirect(url, 308)
  }

  // RM21305 — a restaurant link with a dish in it (the app's "Who are you taking?" invite) opens the invited page.
  // Every other restaurant address, the ones Google reads included, is answered exactly as before.
  const invited = invitedTarget(pathname, request.nextUrl.searchParams.get("d"))
  if (invited) return shareV2Response(request, invited)

  // RM20616 A12 U3 — off unless SHARE_V2_PAGES=1: with it off this block does nothing and every
  // address below is handled exactly as before.
  // PROFILE_PAGES=1 turns on the /u/ profile page alone ("Add me", Devon, 22 Dec 2026).
  if (profilePagesOn()) {
    const target = shareV2Target(pathname)
    if (target && (target.kind === "profile" || shareV2PagesOn())) return shareV2Response(request, target)
  }

  // RM20616 O2 Q8 — off unless OWNER_EMAIL_LINKS=1: the weekly owner email's /o/ buttons hand on to the
  // existing /app page. Answered before the locale rules, which would send /id/o/... to English.
  if (ownerEmailLinksOn()) {
    const target = ownerEmailLinkTarget(pathname, request.nextUrl.searchParams)
    if (target) {
      const url = request.nextUrl.clone()
      url.pathname = target
      url.search = ""
      const response = NextResponse.redirect(url, 307)
      response.headers.set("Cache-Control", "private, no-store")
      return response
    }
  }

  // Editorial, legal, restaurant and meal pages have not been translated yet.
  // A manually entered /id URL falls back to the canonical English route
  // instead of presenting English content under an Indonesian URL.
  const translated = isIndonesianRoute(pathname) || (
    process.env.MAKAN_WEBSITE_FIXTURES === "1" && process.env.MAKAN_HOME_PREVIEW === "1" &&
    process.env.DECISION_HOME !== "0" && reviewPage(pathname)
  )
  if (pathname.startsWith("/id/") && !translated) {
    const url = request.nextUrl.clone()
    url.pathname = stripLocalePrefix(pathname)
    // No cookie: landing on an untranslated /id address is not a language choice (Devon, 28 Nov 2026).
    return NextResponse.redirect(url, 307)
  }

  if (!translated) return englishOnlyMiddleware(request)
  const response = localizedMiddleware(withLanguagePick(request))
  // An unprefixed address answers in the browser's language (or the switcher's pick), so any cache
  // must keep one copy per language: without this, an /id redirect could be served to an English
  // browser, or the reverse. Prefixed /id addresses always show Bahasa and need no Vary.
  // This holds for the redirect only: Next drops it from a cached English page, which then answers everyone from the
  // CDN. That page checks the language itself (lib/system-language.ts).
  if (!hasIndonesianPrefix(pathname)) varyOnLanguage(response)
  return response
}

function hasIndonesianPrefix(pathname: string) {
  return pathname === "/id" || pathname.startsWith("/id/")
}

/**
 * A language picked in a switcher (LANG_COOKIE) stands in for the browser's Accept-Language, so the visitor keeps
 * the language they chose. Without a pick, the browser's own language decides. An address with a prefix (/id/...)
 * always shows that language either way.
 */
export function withLanguagePick(request: NextRequest): NextRequest {
  const pick = request.cookies.get(LANG_COOKIE)?.value
  if (pick !== "en" && pick !== "id") return request
  const headers = new Headers(request.headers)
  headers.set("accept-language", pick)
  return new NextRequest(request, { headers })
}

export const config = {
  // Skip APIs, Next internals and any request with a file extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
}
