import type { LinkKind, LinkSource } from "./web-event"

// RM20320 — a taste-match link carries its key in the path (/taste/<id>/<key>), so a page view must
// never upload it. Table invites keep theirs in the query/fragment, which are stripped.
export function redactAnalyticsUrl(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.search = ""
  url.hash = ""
  url.pathname = url.pathname.replace(/^((?:\/id)?\/taste\/)[^/]+\/[^/]+/, "$1redacted/redacted")
  url.pathname = url.pathname.replace(/^((?:\/id)?\/(?:invite|claim)\/).+/, "$1redacted")
  // RM20616 helper link — a helper invite's token is a bearer token in the path (/help/<token>).
  url.pathname = url.pathname.replace(/^((?:\/id)?\/help\/).+/, "$1redacted")
  // RM20616 A12 U3 — a public profile's address is a person's handle and permanent key.
  url.pathname = url.pathname.replace(/^((?:\/id)?\/u\/).+/, "$1redacted")
  // A meal id is public, but it resolves to a person's handle (U3 review, Low 8). /m/ is the short form.
  url.pathname = url.pathname.replace(/^((?:\/id)?\/(?:meal|m)\/).+/, "$1redacted")
  return url.toString()
}

// The share and handoff pages (invite, taste match, claim, profile, meal short link, restaurant/dish link, helper invite).
// Google never runs on them; our own count (/api/m) does, with the redacted path only.
const HANDOFF = /^\/(?:id\/)?(?:invite|taste|claim|u|m|p|help)(?:\/|$)/

export const isHandoffPath = (pathname: string): boolean => HANDOFF.test(pathname)

/** RM21305 — a restaurant link with a dish in it is a friend's invite (proxy.ts), so it is a handoff page as well. */
export const isInvitedLink = (pathname: string, search: string): boolean =>
  /^\/(?:id\/)?places\/[^/]+$/.test(pathname) && /[?&]d=/.test(search)

/**
 * The kind of shared link a page is, for share_landing_viewed. Only the kind is kept, never the id in
 * the address. A restaurant page (/places/<slug>) is also the public search page, so it counts as a
 * shared link only when it arrived with the app's src= tag; src=table is the venue's table card, as is
 * the printed venue QR (/r/<slug>).
 */
export function shareLinkKind(pathname: string, source?: LinkSource): LinkKind | null {
  const [first, ...rest] = pathname.replace(/^\/id(?=\/|$)/, "").split("/").filter(Boolean)
  if (!rest.length) return null
  switch (first) {
    case "invite": return "invite"
    case "taste": return "taste"
    case "claim": return "claim"
    case "u": return "profile"
    case "m": case "meal": return "meal"
    case "p": return rest.length > 1 ? "dish" : "place"
    case "r": return "table_card"
    case "places": return !source || rest.length !== 1 ? null : source === "table" ? "table_card" : "place"
    default: return null
  }
}
